//! Uma sala: os lugares, a fase, quem manda e os relógios. Cada sala é uma tarefa própria.

use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use axum::body::Bytes;
use axum::extract::ws::Message;
use tokio::sync::{mpsc, oneshot};
use tokio::time::{Instant, sleep_until};

use crate::ajustes::Ajustes;
use crate::partida::Partida;
use crate::protocolo::*;
use crate::regras::{MAX_JOGADORES, MIN_JOGADORES, RODADAS};
use crate::sorte::Sorte;

/// Fila de saída de uma conexão. Largar o `Sender` fecha a conexão depois de entregar o que já está nela.
pub type Fio = mpsc::Sender<Message>;
/// Cabe uma rodada inteira de áudio (56 quadros) e folga para os retratos.
pub const FILA_DE_SAIDA: usize = 160;
/// Curta de propósito: cada pedido pode carregar um pedaço de áudio.
const FILA_DE_PEDIDOS: usize = 4;

pub enum Pedido {
    Entra { conexao: u64, id: String, nome: String, fio: Fio, resposta: oneshot::Sender<Result<(), Codigo>> },
    Comando { conexao: u64, entrada: Entrada },
    Audio { conexao: u64, quadro: Bytes },
    Caiu { conexao: u64 },
}

pub type Porta = mpsc::Sender<Pedido>;

// ── Todas as salas ──────────────────────────────────────────────────

/// Bichos de 4 ou 5 letras, sem acento.
const BICHOS: [&str; 30] = [
    "ARARA", "BODE", "CABRA", "CISNE", "COALA", "CORVO", "FOCA", "GALO", "GANSO", "GATO", "GRILO", "HIENA", "JEGUE",
    "LEBRE", "LHAMA", "LINCE", "LOBO", "MARTA", "PANDA", "PATO", "POMBO", "PUMA", "RATO", "SAPO", "SURI", "TATU",
    "TIGRE", "TRUTA", "URSO", "ZEBRA",
];

fn sorteia_codigo(sorte: &mut Sorte) -> String {
    format!("{}-{:03}", BICHOS[sorte.ate(BICHOS.len())], sorte.ate(1000))
}

/// Aceita minúsculas e a falta do hífen.
fn arruma_codigo(codigo: &str) -> String {
    let mut limpo: String = codigo.trim().chars().filter(|&c| c != '-').take(12).collect();
    limpo.make_ascii_uppercase();
    if let Some(numero) = limpo.find(|c: char| c.is_ascii_digit()) {
        limpo.insert(numero, '-');
    }
    limpo
}

struct Mapa {
    ajustes: Arc<Ajustes>,
    salas: Mutex<HashMap<String, Porta>>,
    criadas: AtomicU64,
}

#[derive(Clone)]
pub struct Salas(Arc<Mapa>);

impl Salas {
    pub fn novas(ajustes: Arc<Ajustes>) -> Self {
        Self(Arc::new(Mapa { ajustes, salas: Mutex::default(), criadas: AtomicU64::new(0) }))
    }

    fn mapa(&self) -> MutexGuard<'_, HashMap<String, Porta>> {
        self.0.salas.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub fn abre(&self) -> Result<Porta, Codigo> {
        let mut salas = self.mapa();
        if salas.len() >= self.0.ajustes.salas {
            return Err(Codigo::Lotado);
        }
        let mut sorte = Sorte::do_sistema();
        let codigo = loop {
            let codigo = sorteia_codigo(&mut sorte);
            if !salas.contains_key(&codigo) {
                break codigo;
            }
        };
        let (porta, pedidos) = mpsc::channel(FILA_DE_PEDIDOS);
        salas.insert(codigo.clone(), porta.clone());
        self.0.criadas.fetch_add(1, Ordering::Relaxed);
        let vaga = Vaga { salas: self.clone(), codigo: codigo.clone() };
        let sala = Sala::nova(codigo, self.0.ajustes.clone());
        tokio::spawn(async move {
            // Dentro da tarefa, para a vaga ser devolvida até se a sala quebrar.
            let _vaga = vaga;
            sala.roda(pedidos).await;
        });
        Ok(porta)
    }

    pub fn acha(&self, codigo: &str) -> Option<Porta> {
        self.mapa().get(&arruma_codigo(codigo)).cloned()
    }

    pub fn abertas(&self) -> usize {
        self.mapa().len()
    }

    /// Quantas salas já foram abertas desde que o servidor subiu.
    pub fn criadas(&self) -> u64 {
        self.0.criadas.load(Ordering::Relaxed)
    }
}

struct Vaga {
    salas: Salas,
    codigo: String,
}

impl Drop for Vaga {
    fn drop(&mut self) {
        self.salas.mapa().remove(&self.codigo);
    }
}

// ── Uma sala ────────────────────────────────────────────────────────

struct Jogador {
    id: String,
    nome: String,
    k: usize,
    fio: Option<(u64, Fio)>,
    /// Desde quando está desligado (só vale sem `fio`).
    caiu_em: Instant,
    pronto: bool,
    joga: bool,
    /// Mandou `sair` com a partida em curso ou na `final`: fica na lista, sem segurar nada.
    saiu: bool,
}

impl Jogador {
    fn on(&self) -> bool {
        self.fio.is_some()
    }
}

struct Sala {
    codigo: String,
    ajustes: Arc<Ajustes>,
    fase: Fase,
    /// Em ordem de lugar.
    jogadores: Vec<Jogador>,
    dono: usize,
    partida: Option<Partida>,
    cursor: usize,
    toque: u32,
    /// Entrou em `noar`: falta mandar os pedaços a todos.
    deve_quadros: bool,
    nasceu: Instant,
    vazia_desde: Option<Instant>,
    fechada: bool,
}

impl Sala {
    fn nova(codigo: String, ajustes: Arc<Ajustes>) -> Self {
        let agora = Instant::now();
        Self {
            codigo,
            ajustes,
            fase: Fase::Sala,
            jogadores: Vec::new(),
            dono: 0,
            partida: None,
            cursor: 0,
            toque: 0,
            deve_quadros: false,
            nasceu: agora,
            vazia_desde: Some(agora),
            fechada: false,
        }
    }

    async fn roda(mut self, mut pedidos: mpsc::Receiver<Pedido>) {
        while !self.fechada {
            let alarme = self.alarme();
            tokio::select! {
                pedido = pedidos.recv() => match pedido {
                    Some(pedido) => self.atende(pedido),
                    None => return,
                },
                () = sleep_until(alarme) => self.toca_alarme(Instant::now()),
            }
        }
    }

    // ── Relógios ────────────────────────────────────────────────────

    fn vence_vazia(&self) -> Option<Instant> {
        let parada = matches!(self.fase, Fase::Sala | Fase::Final);
        let prazo = if parada { self.ajustes.vazia_parada } else { self.ajustes.vazia_em_jogo };
        self.vazia_desde.map(|desde| desde + prazo)
    }

    /// Quando o cargo do dono desligado passa adiante. Sem ninguém para receber, não há prazo.
    fn vence_dono(&self) -> Option<Instant> {
        self.herdeiro()?;
        match self.jogadores.iter().find(|j| j.k == self.dono) {
            Some(dono) if dono.on() => None,
            Some(dono) if !dono.saiu => Some(dono.caiu_em + self.ajustes.dono),
            _ => Some(self.nasceu),
        }
    }

    fn herdeiro(&self) -> Option<usize> {
        self.jogadores.iter().find(|j| j.on()).map(|j| j.k)
    }

    fn alarme(&self) -> Instant {
        let quedas = self.jogadores.iter().filter(|j| self.fase == Fase::Sala && !j.on());
        let quedas = quedas.map(|j| j.caiu_em + self.ajustes.queda).min();
        [self.vence_vazia(), self.vence_dono(), quedas]
            .into_iter()
            .flatten()
            .fold(self.nasceu + self.ajustes.vida, Instant::min)
    }

    fn toca_alarme(&mut self, agora: Instant) {
        if self.nasceu + self.ajustes.vida <= agora || self.vence_vazia().is_some_and(|t| t <= agora) {
            return self.encerra();
        }
        if self.fase == Fase::Sala {
            let queda = self.ajustes.queda;
            self.jogadores.retain(|j| j.on() || j.caiu_em + queda > agora);
        }
        self.avisa();
    }

    /// Acabou a sala: o celular recebe o mesmo aviso de quando ela não existe.
    fn encerra(&mut self) {
        for jogador in &mut self.jogadores {
            if let Some((_, fio)) = jogador.fio.take() {
                let _ = fio.try_send(Message::text(Codigo::SalaInexistente.texto()));
            }
        }
        self.fechada = true;
    }

    // ── Pedidos ─────────────────────────────────────────────────────

    /// Uma conexão já substituída não acha ninguém, e o que ela mandar não vale.
    fn de(&self, conexao: u64) -> Option<usize> {
        self.jogadores.iter().position(|j| j.fio.as_ref().is_some_and(|(c, _)| *c == conexao))
    }

    fn atende(&mut self, pedido: Pedido) {
        match pedido {
            Pedido::Entra { conexao, id, nome, fio, resposta } => {
                let entrou = self.entra(conexao, &id, &nome, fio);
                let _ = resposta.send(entrou.map(|_| ()));
                if let Ok(k) = entrou {
                    self.avisa();
                    if matches!(self.fase, Fase::Noar | Fase::Palpite | Fase::Revela) && !self.manda_quadros(Some(k)) {
                        self.avisa();
                    }
                }
            }
            Pedido::Comando { conexao, entrada } => {
                if let Some(quem) = self.de(conexao) {
                    self.obedece(quem, entrada);
                }
            }
            Pedido::Audio { conexao, quadro } => {
                if let Some(quem) = self.de(conexao) {
                    self.guarda_audio(quem, quadro);
                }
            }
            Pedido::Caiu { conexao } => {
                if let Some(quem) = self.de(conexao) {
                    self.solta(quem);
                    self.avisa();
                }
            }
        }
    }

    fn solta(&mut self, quem: usize) {
        self.jogadores[quem].fio = None;
        self.jogadores[quem].caiu_em = Instant::now();
    }

    fn entra(&mut self, conexao: u64, id: &str, nome: &str, fio: Fio) -> Result<usize, Codigo> {
        let parada = matches!(self.fase, Fase::Sala | Fase::Final);
        if let Some(jogador) = self.jogadores.iter_mut().find(|j| j.id == id) {
            if jogador.saiu && !parada {
                return Err(Codigo::EmJogo);
            }
            if let Some((_, antigo)) = jogador.fio.replace((conexao, fio)) {
                let _ = antigo.try_send(Message::text(Codigo::OutraConexao.texto()));
            }
            jogador.saiu = false;
            return Ok(jogador.k);
        }
        if !parada {
            return Err(Codigo::EmJogo);
        }
        let nome = nome_valido(nome).ok_or(Codigo::Nome)?;
        let agora = Instant::now();
        let livre = (0..MAX_JOGADORES).find(|k| self.jogadores.iter().all(|j| j.k != *k));
        // Na `final` a lista ainda guarda quem foi embora, por causa do placar: o lugar deles serve.
        let sumiu =
            |j: &&Jogador| self.fase == Fase::Final && !j.on() && (j.saiu || j.caiu_em + self.ajustes.queda <= agora);
        let k = livre.or_else(|| self.jogadores.iter().find(sumiu).map(|j| j.k)).ok_or(Codigo::SalaCheia)?;
        self.jogadores.retain(|j| j.k != k);
        self.jogadores.push(Jogador {
            id: id.to_owned(),
            nome,
            k,
            fio: Some((conexao, fio)),
            caiu_em: agora,
            pronto: false,
            joga: self.fase == Fase::Sala,
            saiu: false,
        });
        self.jogadores.sort_by_key(|j| j.k);
        Ok(k)
    }

    /// O que chega fora de hora é ignorado: quem mandou ainda não tinha visto o último retrato.
    fn obedece(&mut self, quem: usize, entrada: Entrada) {
        let manda = self.jogadores[quem].k == self.dono;
        match entrada {
            Entrada::Sair => return self.sai(quem),
            Entrada::Tirar { k } if manda && self.fase == Fase::Sala && k != self.dono => {
                let Some(alvo) = self.jogadores.iter().position(|j| j.k == k) else { return };
                if let Some((_, fio)) = self.jogadores.remove(alvo).fio {
                    let _ = fio.try_send(Message::text(Codigo::Tirado.texto()));
                }
            }
            Entrada::Comecar if manda && matches!(self.fase, Fase::Sala | Fase::Final) => {
                if !self.comeca() {
                    return;
                }
            }
            Entrada::Pronto if self.fase == Fase::Gravar => {
                let Some((partida, eu)) = self.parte(quem) else { return };
                if !partida.gravou_tudo(eu) {
                    return;
                }
                self.jogadores[quem].pronto = true;
            }
            Entrada::Palpites { textos } if self.fase == Fase::Palpite => {
                let Some((partida, eu)) = self.parte(quem) else { return };
                partida.palpita(eu, textos);
                self.jogadores[quem].pronto = true;
            }
            Entrada::Voto { i } if self.fase == Fase::Voto => {
                let Some((partida, eu)) = self.parte(quem) else { return };
                if !partida.vota(eu, i) {
                    return;
                }
                self.jogadores[quem].pronto = true;
            }
            Entrada::Tocar if manda && matches!(self.fase, Fase::Noar | Fase::Revela) => self.toque += 1,
            Entrada::Seguir { fase, cursor } if manda => {
                // O dono diz de onde quer sair. Se a sala já saiu de lá sozinha, o toque dele não pula nada.
                if fase.is_some_and(|f| f != self.fase) || cursor.is_some_and(|c| c != self.cursor) {
                    return;
                }
                if !self.segue() {
                    return;
                }
            }
            _ => return,
        }
        self.anda_sozinha();
        self.avisa();
    }

    /// A partida e o índice do jogador nela.
    fn parte(&mut self, quem: usize) -> Option<(&mut Partida, usize)> {
        let k = self.jogadores[quem].k;
        let joga = self.jogadores[quem].joga;
        let partida = self.partida.as_mut().filter(|_| joga)?;
        let eu = partida.lugares.iter().position(|&l| l == k)?;
        Some((partida, eu))
    }

    fn guarda_audio(&mut self, quem: usize, quadro: Bytes) {
        if self.fase != Fase::Gravar {
            return;
        }
        if self.parte(quem).is_some_and(|(partida, eu)| partida.grava(eu, quadro)) && !self.manda_retrato(quem) {
            // Só quem mandou vê diferença. Se nem o retrato coube na fila dele, a conexão já era.
            self.solta(quem);
            self.avisa();
        }
    }

    fn sai(&mut self, quem: usize) {
        self.solta(quem);
        let guarda = !matches!(self.fase, Fase::Sala) && self.jogadores[quem].joga;
        if guarda {
            self.jogadores[quem].saiu = true;
        } else {
            self.jogadores.remove(quem);
        }
        let em_jogo = !matches!(self.fase, Fase::Sala | Fase::Final);
        if em_jogo && self.jogadores.iter().all(|j| j.saiu) {
            // Ninguém mais pode voltar.
            return self.encerra();
        }
        self.anda_sozinha();
        self.avisa();
    }

    // ── Fases ───────────────────────────────────────────────────────

    fn comeca(&mut self) -> bool {
        if self.jogadores.iter().filter(|j| j.on()).count() < MIN_JOGADORES {
            return false;
        }
        // Na `sala`, quem caiu há pouco ainda tem o lugar e entra na conta (o dono pode tirar antes).
        // Na `final`, a partida nova é só de quem está ligado.
        if self.fase == Fase::Final {
            self.jogadores.retain(Jogador::on);
        }
        for jogador in &mut self.jogadores {
            jogador.joga = true;
        }
        self.partida = Some(Partida::nova(self.jogadores.iter().map(|j| j.k).collect(), Sorte::do_sistema()));
        self.muda(Fase::Gravar);
        true
    }

    fn muda(&mut self, fase: Fase) {
        self.fase = fase;
        self.cursor = 0;
        for jogador in &mut self.jogadores {
            jogador.pronto = false;
        }
        let Some(partida) = &mut self.partida else { return };
        match fase {
            Fase::Noar => {
                self.toque += 1;
                self.deve_quadros = true;
            }
            Fase::Revela => {
                self.toque += 1;
                partida.pontua();
            }
            Fase::Placar => partida.soma(),
            Fase::Final => partida.apaga_audio(),
            _ => {}
        }
    }

    /// O `seguir` do dono.
    fn segue(&mut self) -> bool {
        let Some(partida) = &mut self.partida else { return false };
        let ultima = self.cursor + 1 >= partida.n();
        match self.fase {
            Fase::Sala | Fase::Final => return false,
            Fase::Noar | Fase::Revela if !ultima => {
                self.cursor += 1;
                self.toque += 1;
            }
            Fase::Gravar => self.muda(Fase::Noar),
            Fase::Noar => self.muda(Fase::Palpite),
            Fase::Palpite => self.muda(Fase::Revela),
            Fase::Revela => self.muda(Fase::Placar),
            Fase::Placar => {
                let proxima = if partida.proxima_rodada() { Fase::Gravar } else { Fase::Voto };
                self.muda(proxima);
            }
            Fase::Voto => self.muda(Fase::Final),
        }
        true
    }

    /// Se todos os que ainda contam estão prontos, passa adiante. Quem caiu conta; quem saiu, não.
    fn anda_sozinha(&mut self) {
        if !matches!(self.fase, Fase::Gravar | Fase::Palpite | Fase::Voto) {
            return;
        }
        let mut contam = self.jogadores.iter().filter(|j| j.joga && !j.saiu).peekable();
        if contam.peek().is_some() && contam.all(|j| j.pronto) {
            self.segue();
        }
    }

    // ── Mensagens ───────────────────────────────────────────────────

    /// Acerta quem manda e se há alguém ligado, e conta a novidade a todos.
    fn avisa(&mut self) {
        loop {
            let agora = Instant::now();
            if self.jogadores.iter().any(Jogador::on) {
                self.vazia_desde = None;
            } else {
                self.vazia_desde.get_or_insert(agora);
            }
            if let (Some(vence), Some(k)) = (self.vence_dono(), self.herdeiro())
                && vence <= agora
            {
                self.dono = k;
            }
            let mut todos_ouviram = true;
            for quem in 0..self.jogadores.len() {
                if self.jogadores[quem].on() && !self.manda_retrato(quem) {
                    // Fila cheia ou conexão morta: larga o fio e conta aos outros. A pessoa pode voltar.
                    self.solta(quem);
                    todos_ouviram = false;
                }
            }
            // O retrato vai antes: ele diz quais pedaços existem.
            if std::mem::take(&mut self.deve_quadros) {
                todos_ouviram &= self.manda_quadros(None);
            }
            if todos_ouviram {
                return;
            }
        }
    }

    /// Falso se o jogador não está ouvindo.
    fn manda_retrato(&self, quem: usize) -> bool {
        let jogador = &self.jogadores[quem];
        let Some((_, fio)) = &jogador.fio else { return false };
        let Ok(texto) = serde_json::to_string(&self.retrato(jogador)) else { return false };
        fio.try_send(Message::text(texto)).is_ok()
    }

    /// Os pedaços da rodada, para um lugar ou para todos. Os bytes são compartilhados, não copiados.
    /// Falso se alguém não estava ouvindo e foi desligado: aí é preciso avisar os outros.
    fn manda_quadros(&mut self, so: Option<usize>) -> bool {
        let Some(partida) = &self.partida else { return true };
        let mut todos_ouviram = true;
        for jogador in self.jogadores.iter_mut().filter(|j| so.is_none_or(|k| j.k == k)) {
            let Some((_, fio)) = &jogador.fio else { continue };
            if !partida.quadros().all(|q| fio.try_send(Message::Binary(q.clone())).is_ok()) {
                jogador.fio = None;
                jogador.caiu_em = Instant::now();
                todos_ouviram = false;
            }
        }
        todos_ouviram
    }

    fn retrato(&self, para: &Jogador) -> Retrato<'_> {
        let fase = self.fase;
        let partida = self.partida.as_ref();
        let fitas_no_ar = matches!(fase, Fase::Noar | Fase::Revela);
        let apurada = partida.filter(|_| fase == Fase::Final).map(Partida::apura);
        let (votos, melhor) = apurada.map_or((None, None), |(votos, melhor)| (Some(votos), Some(melhor)));
        Retrato {
            t: "sala",
            codigo: &self.codigo,
            eu: para.k,
            dono: self.dono,
            fase,
            jogadores: self
                .jogadores
                .iter()
                .map(|j| JogadorVisto { k: j.k, nome: &j.nome, on: j.on(), pronto: j.pronto || j.saiu, joga: j.joga })
                .collect(),
            rodada: partida.map_or(0, |p| p.rodada),
            rodadas: RODADAS,
            meus: partida.filter(|_| fase == Fase::Gravar).and_then(|p| {
                let eu = p.lugares.iter().position(|&k| k == para.k)?;
                Some(p.meus(eu))
            }),
            frases: partida.filter(|_| fitas_no_ar || fase == Fase::Palpite).map(|p| p.frases(fase == Fase::Revela)),
            cursor: fitas_no_ar.then_some(self.cursor),
            toque: fitas_no_ar.then_some(self.toque),
            // O lugar de quem foi embora pode ter passado a outro na `final`: a linha dele sai do placar.
            pontos: partida.filter(|_| matches!(fase, Fase::Placar | Fase::Voto | Fase::Final)).map(|p| {
                let mut placar = p.placar();
                placar.retain(|linha| self.jogadores.iter().any(|j| j.k == linha.k && j.joga));
                placar
            }),
            fitas: partida.filter(|_| matches!(fase, Fase::Voto | Fase::Final)).map(Partida::todas),
            votos,
            melhor,
        }
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn codigo_aceita_minuscula_e_falta_de_hifen() {
        for escrito in ["PATO-482", "pato-482", "pato482", " Pato482 "] {
            assert_eq!(arruma_codigo(escrito), "PATO-482");
        }
        assert_eq!(arruma_codigo(""), "");
        assert_eq!(arruma_codigo("ção"), "çãO");
    }

    #[test]
    fn bichos_seguem_o_formato() {
        let mut bichos = BICHOS.to_vec();
        bichos.dedup();
        assert_eq!(bichos.len(), BICHOS.len(), "repetido ou fora de ordem");
        assert!(bichos.is_sorted());
        assert!(bichos.iter().all(|b| (4..=5).contains(&b.len()) && b.bytes().all(|c| c.is_ascii_uppercase())));
        assert_eq!(sorteia_codigo(&mut Sorte::com_semente(1)).split('-').nth(1).map(str::len), Some(3));
    }
}
