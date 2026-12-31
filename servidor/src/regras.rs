//! Regras do jogo: distribuição dos pedaços e pontuação. Mesmas de `nucleo/regras.js`.

use std::collections::HashMap;

use unicode_normalization::UnicodeNormalization;

use crate::sorte::Sorte;

pub const MIN_JOGADORES: usize = 3;
pub const MAX_JOGADORES: usize = 8;
pub const RODADAS: usize = 3;
/// Quem ficou de fora da frase vale em dobro.
pub const PESO_DE_FORA: u32 = 2;

/// Os de `nucleo/voz.js`, menos o `normal`.
pub const TONS: [&str; 9] = [
    "bravo",
    "sussurrando",
    "narrador de futebol",
    "robô",
    "cantando ópera",
    "chorando",
    "com sono",
    "fofoqueiro",
    "vilão de novela",
];

/// Quantos pedaços tem cada frase numa sala de `n` pessoas.
pub fn pedacos_por(n: usize) -> usize {
    if n <= 5 { 4 } else { n - 1 }
}

#[derive(Clone, Debug)]
pub struct Divisao {
    pub fora: Option<usize>,
    /// Jogador de cada pedaço, na ordem da frase.
    pub donos: Vec<usize>,
}

/// `n` frases para `n` jogadores, todas com a mesma quantidade de pedaços. De 4 jogadores para cima cada
/// frase deixa um de fora, e cada um fica de fora de exatamente uma. Quem participa da frase grava pelo menos
/// um pedaço, ninguém grava dois vizinhos e todos gravam a mesma quantidade na rodada.
pub fn distribuir(n: usize, sorte: &mut Sorte) -> Vec<Divisao> {
    let p = pedacos_por(n);
    let mut roda: Vec<usize> = (0..n).collect();
    sorte.embaralha(&mut roda);
    (0..n)
        .map(|f| {
            let fora = (n >= 4).then(|| roda[f]);
            let mut donos: Vec<usize> = roda.iter().copied().filter(|&j| Some(j) != fora).collect();
            // Pedaços que sobram vão para quem está logo depois na roda: cada um repete o mesmo número de vezes.
            let sobra = p.saturating_sub(donos.len());
            donos.extend((0..sobra).map(|e| roda[(f + 1 + e) % n]));
            // De 3 a 8 jogadores sobra no máximo um pedaço, então metade das ordens serve.
            loop {
                sorte.embaralha(&mut donos);
                if donos.windows(2).all(|par| par[0] != par[1]) {
                    break;
                }
            }
            Divisao { fora, donos }
        })
        .collect()
}

/// Palavras sem acento, maiúscula ou pontuação.
pub fn limpar(texto: &str) -> Vec<String> {
    let mut palavras = vec![String::new()];
    for c in texto.to_lowercase().nfd().filter(|c| !('\u{300}'..='\u{36f}').contains(c)) {
        if c.is_ascii_alphanumeric() {
            if let Some(palavra) = palavras.last_mut() {
                palavra.push(c);
            }
        } else {
            palavras.push(String::new());
        }
    }
    palavras.retain(|p| !p.is_empty());
    palavras
}

#[derive(Debug, PartialEq, Eq)]
pub struct Pontuacao {
    pub certas: u32,
    pub total: usize,
    /// Uma marca por palavra de `limpar(palpite)`.
    pub marcadas: Vec<bool>,
}

/// Um ponto por palavra da frase que aparece no palpite, sem ligar para acento, maiúscula ou ordem.
/// Palavra repetida no palpite só conta quantas vezes ela existe na frase.
pub fn pontuar(frase: &str, palpite: &str) -> Pontuacao {
    let alvo = limpar(frase);
    let mut resto: HashMap<&str, usize> = HashMap::new();
    for palavra in &alvo {
        *resto.entry(palavra).or_default() += 1;
    }
    let marcadas: Vec<bool> = limpar(palpite)
        .iter()
        .map(|palavra| match resto.get_mut(palavra.as_str()) {
            Some(sobra) if *sobra > 0 => {
                *sobra -= 1;
                true
            }
            _ => false,
        })
        .collect();
    let certas = marcadas.iter().filter(|&&certa| certa).count() as u32;
    Pontuacao { certas, total: alvo.len(), marcadas }
}

/// As palavras do palpite como foram escritas, cada uma com a marca de ter valido ponto.
/// Uma que vira duas depois de limpa ("ja-caré") só vale se as duas valerem.
pub fn marcar(palpite: &str, marcadas: &[bool]) -> Vec<(String, bool)> {
    let mut marcas = marcadas.iter().copied();
    palpite
        .split_whitespace()
        .map(|palavra| {
            let partes = limpar(palavra).len();
            let certas = marcas.by_ref().take(partes).filter(|&certa| certa).count();
            (palavra.to_owned(), partes > 0 && certas == partes)
        })
        .collect()
}
