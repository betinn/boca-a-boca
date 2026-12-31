//! Uma partida: frases, pedaços, palpites, pontos e votos. Não sabe de conexão nem de relógio.
//! Aqui os jogadores são índices de 0 a `n - 1`; `lugares` diz o lugar de cada um na sala.

use axum::body::Bytes;

use crate::frases::{self, Cortada};
use crate::protocolo::*;
use crate::regras::{self, PESO_DE_FORA, RODADAS, TONS};
use crate::sorte::Sorte;

/// 3 s de PCM 16 bits, mono, a 16 kHz.
pub const MAX_AMOSTRAS: usize = 96_000;
/// Primeiro byte do quadro. Depois vêm frase, pedaço e as amostras.
const TIPO_PEDACO: u8 = 1;

struct Pedaco {
    dono: usize,
    tom: &'static str,
    /// O quadro inteiro, pronto para repassar.
    quadro: Option<Bytes>,
}

struct Resultado {
    palavras: Vec<Palavra>,
    pts: u32,
    mult: u32,
}

struct Fita {
    fora: Option<usize>,
    pedacos: Vec<Pedaco>,
    /// Um por jogador, depois de pontuada.
    resultados: Vec<Resultado>,
}

pub struct Partida {
    pub lugares: Vec<usize>,
    pub rodada: usize,
    sorte: Sorte,
    frases: Vec<Vec<Cortada>>,
    /// As da rodada atual.
    fitas: Vec<Fita>,
    palpites: Vec<Vec<String>>,
    pontos: Vec<u32>,
    ganho: Vec<u32>,
    votos: Vec<Option<usize>>,
}

impl Partida {
    pub fn nova(lugares: Vec<usize>, mut sorte: Sorte) -> Self {
        let n = lugares.len();
        let mut partida = Self {
            lugares,
            rodada: 0,
            frases: frases::sortear(n, RODADAS, &mut sorte),
            sorte,
            fitas: Vec::new(),
            palpites: Vec::new(),
            pontos: vec![0; n],
            ganho: vec![0; n],
            votos: vec![None; n],
        };
        partida.abre_rodada();
        partida
    }

    pub fn n(&self) -> usize {
        self.lugares.len()
    }

    /// Sorteia distribuição e tons. O áudio da rodada anterior some aqui.
    fn abre_rodada(&mut self) {
        let n = self.n();
        self.palpites = vec![Vec::new(); n];
        self.fitas = regras::distribuir(n, &mut self.sorte)
            .into_iter()
            .map(|divisao| {
                let mut tons = TONS;
                self.sorte.embaralha(&mut tons);
                let pedacos = divisao.donos.into_iter().zip(tons);
                let pedacos = pedacos.map(|(dono, tom)| Pedaco { dono, tom, quadro: None }).collect();
                Fita { fora: divisao.fora, pedacos, resultados: Vec::new() }
            })
            .collect();
    }

    /// Vai para a rodada seguinte, se houver.
    pub fn proxima_rodada(&mut self) -> bool {
        if self.rodada + 1 >= RODADAS {
            return false;
        }
        self.rodada += 1;
        self.abre_rodada();
        true
    }

    // ── Áudio ───────────────────────────────────────────────────────

    /// Guarda o pedaço, se o quadro for válido e o pedaço for do jogador.
    pub fn grava(&mut self, jogador: usize, quadro: Bytes) -> bool {
        let &[TIPO_PEDACO, frase, pedaco, ref amostras @ ..] = quadro.as_ref() else { return false };
        if amostras.is_empty() || amostras.len() > MAX_AMOSTRAS || !amostras.len().is_multiple_of(2) {
            return false;
        }
        let fita = self.fitas.get_mut(usize::from(frase));
        match fita.and_then(|f| f.pedacos.get_mut(usize::from(pedaco))) {
            Some(alvo) if alvo.dono == jogador => {
                alvo.quadro = Some(quadro);
                true
            }
            _ => false,
        }
    }

    pub fn gravou_tudo(&self, jogador: usize) -> bool {
        self.fitas.iter().flat_map(|f| &f.pedacos).all(|p| p.dono != jogador || p.quadro.is_some())
    }

    /// Os quadros que há, na ordem das fitas.
    pub fn quadros(&self) -> impl Iterator<Item = &Bytes> {
        self.fitas.iter().flat_map(|f| &f.pedacos).filter_map(|p| p.quadro.as_ref())
    }

    pub fn apaga_audio(&mut self) {
        for pedaco in self.fitas.iter_mut().flat_map(|f| &mut f.pedacos) {
            pedaco.quadro = None;
        }
    }

    // ── Palpites, pontos e votos ────────────────────────────────────

    /// Lista curta deixa o resto em branco; o que passa do tamanho é cortado.
    pub fn palpita(&mut self, jogador: usize, textos: Vec<String>) {
        let corta = |t: String| if t.len() <= MAX_PALPITE { t } else { t.chars().take(MAX_PALPITE).collect() };
        self.palpites[jogador] = textos.into_iter().take(self.lugares.len()).map(corta).collect();
    }

    pub fn pontua(&mut self) {
        self.ganho.fill(0);
        let textos = &self.frases[self.rodada];
        for (f, (fita, frase)) in self.fitas.iter_mut().zip(textos).enumerate() {
            fita.resultados.clear();
            for (jogador, palpites) in self.palpites.iter().enumerate() {
                let palpite = palpites.get(f).map_or("", String::as_str);
                let conta = regras::pontuar(&frase.texto, palpite);
                let mult = if fita.fora == Some(jogador) { PESO_DE_FORA } else { 1 };
                let pts = conta.certas * mult;
                let palavras = regras::marcar(palpite, &conta.marcadas);
                let palavras = palavras.into_iter().map(|(txt, ok)| Palavra { txt, ok }).collect();
                fita.resultados.push(Resultado { palavras, pts, mult });
                self.ganho[jogador] += pts;
            }
        }
    }

    pub fn soma(&mut self) {
        for (total, ganho) in self.pontos.iter_mut().zip(&self.ganho) {
            *total += ganho;
        }
    }

    pub fn vota(&mut self, jogador: usize, i: usize) -> bool {
        let vale = i < self.n() * RODADAS;
        if vale {
            self.votos[jogador] = Some(i);
        }
        vale
    }

    /// Votos de cada fita e a mais votada. No empate (ou sem voto nenhum), a de menor `i`.
    pub fn apura(&self) -> (Vec<u32>, usize) {
        let mut conta = vec![0; self.n() * RODADAS];
        for &i in self.votos.iter().flatten() {
            conta[i] += 1;
        }
        let mais = conta.iter().copied().max().unwrap_or(0);
        let melhor = conta.iter().position(|&v| v == mais).unwrap_or(0);
        (conta, melhor)
    }

    // ── O que cada um vê ────────────────────────────────────────────

    pub fn meus(&self, jogador: usize) -> Vec<Meu<'_>> {
        let mut meus = Vec::new();
        for (frase, (fita, cortada)) in self.fitas.iter().zip(&self.frases[self.rodada]).enumerate() {
            for (pedaco, (p, txt)) in fita.pedacos.iter().zip(&cortada.pedacos).enumerate() {
                if p.dono == jogador {
                    meus.push(Meu { frase, pedaco, txt, tom: p.tom, ok: p.quadro.is_some() });
                }
            }
        }
        meus
    }

    /// As frases da rodada. Texto e palpites só com `revela`.
    pub fn frases(&self, revela: bool) -> Vec<FraseVista<'_>> {
        let textos = &self.frases[self.rodada];
        self.fitas.iter().zip(textos).map(|(fita, cortada)| self.vista(fita, cortada, revela)).collect()
    }

    fn vista<'a>(&'a self, fita: &'a Fita, cortada: &'a Cortada, revela: bool) -> FraseVista<'a> {
        let pedacos = fita.pedacos.iter().zip(&cortada.pedacos);
        let palpites = fita.resultados.iter().zip(&self.lugares);
        FraseVista {
            pedacos: pedacos
                .map(|(p, txt)| PedacoVisto {
                    dono: self.lugares[p.dono],
                    tom: p.tom,
                    tem: p.quadro.is_some(),
                    txt: revela.then_some(txt.as_str()),
                })
                .collect(),
            fora: fita.fora.map(|j| self.lugares[j]),
            texto: revela.then_some(cortada.texto.as_str()),
            palpites: revela.then(|| {
                palpites.map(|(r, &k)| PalpiteVisto { k, palavras: &r.palavras, pts: r.pts, mult: r.mult }).collect()
            }),
        }
    }

    /// Em ordem de pontos; no empate, de lugar.
    pub fn placar(&self) -> Vec<Pontos> {
        let linhas = self.lugares.iter().zip(&self.pontos).zip(&self.ganho);
        let mut placar: Vec<_> = linhas.map(|((&k, &pontos), &ganho)| Pontos { k, pontos, ganho }).collect();
        placar.sort_by_key(|p| (std::cmp::Reverse(p.pontos), p.k));
        placar
    }

    /// Todas as frases da partida, para o voto.
    pub fn todas(&self) -> Vec<FitaVista<'_>> {
        let n = self.n();
        let frases = self.frases.iter().flatten().enumerate();
        frases.map(|(i, f)| FitaVista { i, rodada: i / n, frase: i % n, texto: &f.texto }).collect()
    }
}
