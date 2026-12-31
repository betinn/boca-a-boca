//! Prazos e tetos. O padrão é o do protocolo; os testes encurtam o que precisam.

use std::time::Duration;

#[derive(Clone, Debug)]
pub struct Ajustes {
    /// Sites que podem abrir conexão (cabeçalho `Origin`). Vazio: qualquer um.
    pub origens: Vec<String>,

    pub salas: usize,
    /// Conexões ao mesmo tempo, somando todo mundo.
    pub conexoes: usize,
    pub conexoes_por_ip: usize,
    /// Tentativas de entrar em sala que não existe, por IP, dentro da janela.
    pub erros_de_sala: u32,
    pub janela_de_erros: Duration,
    pub mensagens_por_segundo: f64,
    pub rajada: f64,

    /// Para chegar a primeira mensagem.
    pub primeira: Duration,
    pub ping: Duration,
    /// Sem ouvir nada do outro lado.
    pub silencio: Duration,
    /// Para um quadro sair. Quem não lê não segura o servidor.
    pub envio: Duration,

    /// Na fase `sala`, quem caiu perde o lugar.
    pub queda: Duration,
    /// Dono desligado: o cargo passa adiante.
    pub dono: Duration,
    /// Sala sem ninguém ligado, nas fases `sala` e `final`.
    pub vazia_parada: Duration,
    /// Sala sem ninguém ligado, com partida em curso.
    pub vazia_em_jogo: Duration,
    /// Vida máxima de uma sala.
    pub vida: Duration,
}

impl Default for Ajustes {
    fn default() -> Self {
        let s = Duration::from_secs;
        Self {
            origens: Vec::new(),
            salas: 16,
            conexoes: 200,
            conexoes_por_ip: 16,
            erros_de_sala: 20,
            janela_de_erros: s(600),
            mensagens_por_segundo: 20.0,
            rajada: 60.0,
            primeira: s(10),
            ping: s(20),
            silencio: s(45),
            envio: s(20),
            queda: s(60),
            dono: s(15),
            vazia_parada: s(120),
            vazia_em_jogo: s(600),
            vida: s(3 * 3600),
        }
    }
}
