//! Mensagens de texto do WebSocket. O áudio, binário, está em `partida`.

use serde::{Deserialize, Serialize};

pub const MAX_JSON: usize = 4 * 1024;
pub const MAX_NOME: usize = 9;
pub const MAX_PALPITE: usize = 90;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Fase {
    Sala,
    Gravar,
    Noar,
    Palpite,
    Revela,
    Placar,
    Voto,
    Final,
}

#[derive(Debug, Deserialize)]
#[serde(tag = "t", rename_all = "lowercase")]
pub enum Entrada {
    Criar {
        id: String,
        nome: String,
    },
    Entrar {
        sala: String,
        id: String,
        #[serde(default)]
        nome: String,
    },
    Tirar {
        k: usize,
    },
    Comecar,
    Pronto,
    Palpites {
        textos: Vec<String>,
    },
    Voto {
        i: usize,
    },
    Tocar,
    Seguir {
        fase: Option<Fase>,
        cursor: Option<usize>,
    },
    Sair,
}

/// Só objeto: o serde aceitaria também a forma de lista.
pub fn le(texto: &str) -> Option<Entrada> {
    if texto.len() > MAX_JSON || !texto.trim_start().starts_with('{') {
        return None;
    }
    serde_json::from_str(texto).ok()
}

/// O segredo do aparelho: 32 dígitos hexadecimais.
pub fn id_valido(id: &str) -> bool {
    id.len() == 32 && id.bytes().all(|b| b.is_ascii_hexdigit())
}

/// O nome aparado, se servir.
pub fn nome_valido(nome: &str) -> Option<String> {
    let nome = nome.trim();
    let serve = (1..=MAX_NOME).contains(&nome.chars().count()) && !nome.chars().any(char::is_control);
    serve.then(|| nome.to_owned())
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Codigo {
    SalaInexistente,
    SalaCheia,
    EmJogo,
    Lotado,
    Nome,
    Protocolo,
    /// O dono tirou o jogador da sala.
    Tirado,
    /// O mesmo aparelho abriu outra conexão, que ficou valendo.
    OutraConexao,
    /// Errou o código da sala vezes demais.
    MuitasTentativas,
}

impl Codigo {
    pub fn texto(self) -> String {
        #[derive(Serialize)]
        struct Erro {
            t: &'static str,
            cod: Codigo,
        }
        serde_json::to_string(&Erro { t: "erro", cod: self }).unwrap_or_default()
    }
}

// ── Retrato ─────────────────────────────────────────────────────────

/// A sala inteira, do ponto de vista de quem recebe.
#[derive(Serialize)]
pub struct Retrato<'a> {
    pub t: &'static str,
    pub codigo: &'a str,
    pub eu: usize,
    pub dono: usize,
    pub fase: Fase,
    pub jogadores: Vec<JogadorVisto<'a>>,
    pub rodada: usize,
    pub rodadas: usize,
    pub meus: Option<Vec<Meu<'a>>>,
    pub frases: Option<Vec<FraseVista<'a>>>,
    pub cursor: Option<usize>,
    pub toque: Option<u32>,
    pub pontos: Option<Vec<Pontos>>,
    pub fitas: Option<Vec<FitaVista<'a>>>,
    pub votos: Option<Vec<u32>>,
    pub melhor: Option<usize>,
}

#[derive(Serialize)]
pub struct JogadorVisto<'a> {
    pub k: usize,
    pub nome: &'a str,
    pub on: bool,
    pub pronto: bool,
    pub joga: bool,
}

#[derive(Serialize)]
pub struct Meu<'a> {
    pub frase: usize,
    pub pedaco: usize,
    pub txt: &'a str,
    pub tom: &'a str,
    pub ok: bool,
}

#[derive(Serialize)]
pub struct FraseVista<'a> {
    pub pedacos: Vec<PedacoVisto<'a>>,
    pub fora: Option<usize>,
    pub texto: Option<&'a str>,
    pub palpites: Option<Vec<PalpiteVisto<'a>>>,
}

#[derive(Serialize)]
pub struct PedacoVisto<'a> {
    pub dono: usize,
    pub tom: &'a str,
    pub tem: bool,
    pub txt: Option<&'a str>,
}

#[derive(Serialize)]
pub struct PalpiteVisto<'a> {
    pub k: usize,
    pub palavras: &'a [Palavra],
    pub pts: u32,
    pub mult: u32,
}

#[derive(Clone, Debug, Serialize)]
pub struct Palavra {
    pub txt: String,
    pub ok: bool,
}

#[derive(Serialize)]
pub struct Pontos {
    pub k: usize,
    pub pontos: u32,
    pub ganho: u32,
}

#[derive(Serialize)]
pub struct FitaVista<'a> {
    pub i: usize,
    pub rodada: usize,
    pub frase: usize,
    pub texto: &'a str,
}
