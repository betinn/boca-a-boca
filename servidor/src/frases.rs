//! Banco de frases (`dados/frases.json`) e os cortes marcados dentro delas.

use std::sync::LazyLock;

use serde::Deserialize;

use crate::regras::pedacos_por;
use crate::sorte::Sorte;

#[derive(Deserialize)]
pub struct Banco {
    /// Até 5 pedaços (salas de 3 a 6 pessoas).
    pub curtas: Vec<String>,
    /// Até 7 pedaços (salas de 7 e 8 pessoas).
    pub longas: Vec<String>,
}

/// Embutido no binário: `main` o abre na subida, e os testes conferem o conteúdo.
pub static BANCO: LazyLock<Banco> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../dados/frases.json")).expect("dados/frases.json embutido é inválido")
});

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Cortada {
    pub texto: String,
    pub pedacos: Vec<String>,
}

/// Corta uma frase marcada em `p` pedaços: valem os cortes de número 1 a `p - 1`.
pub fn cortar(marcada: &str, p: usize) -> Cortada {
    let mut texto = String::with_capacity(marcada.len());
    let mut pedacos = vec![String::new()];
    for c in marcada.chars() {
        if let Some(numero) = c.to_digit(10) {
            if (numero as usize) < p {
                pedacos.push(String::new());
            }
            continue;
        }
        texto.push(c);
        if let Some(atual) = pedacos.last_mut() {
            atual.push(c);
        }
    }
    let pedacos = pedacos.iter().map(|s| s.trim().to_owned()).collect();
    Cortada { texto, pedacos }
}

/// As frases de uma partida, sem repetir: `[rodada][frase]`.
pub fn sortear(n: usize, rodadas: usize, sorte: &mut Sorte) -> Vec<Vec<Cortada>> {
    let p = pedacos_por(n);
    let mut banco: Vec<&String> = if p <= 5 { &BANCO.curtas } else { &BANCO.longas }.iter().collect();
    sorte.embaralha(&mut banco);
    banco.chunks(n).take(rodadas).map(|r| r.iter().map(|m| cortar(m, p)).collect()).collect()
}
