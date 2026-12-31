//! HTTP e WebSocket: quem pode entrar, quanto pode mandar e para qual sala vai.

use std::net::{IpAddr, SocketAddr};
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};

use axum::Router;
use axum::body::Bytes;
use axum::extract::ws::{Message, WebSocket};
use axum::extract::{ConnectInfo, State, WebSocketUpgrade};
use axum::http::{HeaderMap, StatusCode, header};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use tokio::sync::{mpsc, oneshot};
use tokio::time::{Duration, Instant, MissedTickBehavior, interval, sleep_until, timeout};

use crate::ajustes::Ajustes;
use crate::limite::{Balde, Passe, Porteiro};
use crate::protocolo::{Codigo, Entrada, id_valido, le, nome_valido};
use crate::sala::{FILA_DE_SAIDA, Pedido, Porta, Salas};

/// Commit e PR, postos pelo Actions.
pub const VERSAO: &str = match option_env!("BB_VERSAO") {
    Some(versao) => versao,
    None => "local",
};

/// Quadro que passa disto derruba a conexão antes de ocupar memória.
pub const MAX_QUADRO: usize = 96 * 1024;
/// Para o outro lado ler o último aviso e fechar também.
const DESPEDIDA: Duration = Duration::from_secs(2);

#[derive(Clone)]
pub struct Casa {
    pub salas: Salas,
    ajustes: Arc<Ajustes>,
    porteiro: Porteiro,
    conexoes: Arc<AtomicU64>,
}

impl Casa {
    pub fn nova(ajustes: Ajustes) -> Self {
        let ajustes = Arc::new(ajustes);
        Self {
            salas: Salas::novas(ajustes.clone()),
            porteiro: Porteiro::novo(ajustes.clone()),
            ajustes,
            conexoes: Arc::default(),
        }
    }

    /// Quantas conexões já entraram desde que o servidor subiu.
    pub fn conexoes(&self) -> u64 {
        self.conexoes.load(Ordering::Relaxed)
    }

    pub fn rotas(self) -> Router {
        Router::new()
            .route("/saude", get(|| async { "ok" }))
            .route("/versao", get(|| async { VERSAO }))
            .route("/ws", get(ws))
            .with_state(self)
    }
}

async fn ws(
    State(casa): State<Casa>,
    ConnectInfo(par): ConnectInfo<SocketAddr>,
    cabecalhos: HeaderMap,
    pedido: WebSocketUpgrade,
) -> Response {
    // Outro site não pode gastar as salas pelo navegador de quem o visita.
    let origens = &casa.ajustes.origens;
    let origem = cabecalhos.get(header::ORIGIN).and_then(|o| o.to_str().ok()).unwrap_or_default();
    if !origens.is_empty() && !origens.iter().any(|o| o == origem) {
        return StatusCode::FORBIDDEN.into_response();
    }
    let Some(passe) = casa.porteiro.entra(endereco(par, &cabecalhos)) else {
        return StatusCode::TOO_MANY_REQUESTS.into_response();
    };
    pedido
        .max_message_size(MAX_QUADRO)
        .max_frame_size(MAX_QUADRO)
        .read_buffer_size(4 * 1024)
        .write_buffer_size(0)
        .max_write_buffer_size(2 * MAX_QUADRO)
        .on_upgrade(move |fio| atende(casa, passe, fio))
}

/// Atrás do proxy local, o endereço é o último que o proxy anotou. Fora dele, o da conexão.
fn endereco(par: SocketAddr, cabecalhos: &HeaderMap) -> IpAddr {
    let anotado = || {
        let valor = cabecalhos.get_all("x-forwarded-for").iter().next_back()?.to_str().ok()?;
        valor.rsplit(',').next()?.trim().parse().ok()
    };
    if par.ip().is_loopback() { anotado().unwrap_or(par.ip()) } else { par.ip() }
}

/// Uma conexão, do começo ao fim. O `passe` devolve a vaga do endereço quando ela termina.
async fn atende(casa: Casa, passe: Passe, fio: WebSocket) {
    let mut linha =
        Linha { fio, conexao: casa.conexoes.fetch_add(1, Ordering::Relaxed), ajustes: casa.ajustes.clone() };
    let (sai, mut fila) = mpsc::channel(FILA_DE_SAIDA);
    let Ok(primeira) = timeout(casa.ajustes.primeira, linha.primeira()).await else { return };
    let aviso = match acha_lugar(&casa, &passe, linha.conexao, sai, primeira).await {
        Ok(porta) => {
            let aviso = linha.conversa(&porta, &mut fila).await;
            let _ = porta.send(Pedido::Caiu { conexao: linha.conexao }).await;
            aviso
        }
        Err(codigo) => Some(codigo),
    };
    linha.despede(aviso).await;
}

async fn acha_lugar(
    casa: &Casa,
    passe: &Passe,
    conexao: u64,
    fio: mpsc::Sender<Message>,
    primeira: Option<Entrada>,
) -> Result<Porta, Codigo> {
    let (porta, id, nome) = match primeira {
        Some(Entrada::Criar { id, nome }) if id_valido(&id) => {
            nome_valido(&nome).ok_or(Codigo::Nome)?;
            (casa.salas.abre()?, id, nome)
        }
        Some(Entrada::Entrar { sala, id, nome }) if id_valido(&id) => {
            if !passe.pode_tentar() {
                return Err(Codigo::MuitasTentativas);
            }
            let Some(porta) = casa.salas.acha(&sala) else {
                passe.errou();
                return Err(Codigo::SalaInexistente);
            };
            (porta, id, nome)
        }
        _ => return Err(Codigo::Protocolo),
    };
    let (resposta, espera) = oneshot::channel();
    let pedido = Pedido::Entra { conexao, id, nome, fio, resposta };
    porta.send(pedido).await.map_err(|_| Codigo::SalaInexistente)?;
    espera.await.unwrap_or(Err(Codigo::SalaInexistente))?;
    Ok(porta)
}

struct Linha {
    fio: WebSocket,
    conexao: u64,
    ajustes: Arc<Ajustes>,
}

impl Linha {
    async fn primeira(&mut self) -> Option<Entrada> {
        loop {
            match self.fio.recv().await?.ok()? {
                Message::Text(texto) => return le(&texto),
                Message::Ping(_) | Message::Pong(_) => {}
                _ => return None,
            }
        }
    }

    /// Leva e traz mensagens até um dos lados fechar. Devolve o erro a contar na despedida, se houver.
    async fn conversa(&mut self, porta: &Porta, fila: &mut mpsc::Receiver<Message>) -> Option<Codigo> {
        let mut balde = Balde::novo(&self.ajustes, Instant::now());
        let mut ouvido = Instant::now();
        let mut ping = interval(self.ajustes.ping);
        ping.set_missed_tick_behavior(MissedTickBehavior::Delay);
        loop {
            tokio::select! {
                quadro = fila.recv() => {
                    let quadro = quadro?;
                    let audio = matches!(quadro, Message::Binary(_));
                    if !self.envia(quadro).await {
                        return None;
                    }
                    // O ping espera na fila atrás do áudio: numa rede lenta, o silêncio só conta depois dele.
                    if audio {
                        ouvido = Instant::now();
                    }
                }
                quadro = self.fio.recv() => {
                    let quadro = quadro?.ok()?;
                    ouvido = Instant::now();
                    if !balde.tira(ouvido) {
                        return None;
                    }
                    let pedido = match quadro {
                        Message::Text(texto) => match le(&texto) {
                            None | Some(Entrada::Criar { .. } | Entrada::Entrar { .. }) => return Some(Codigo::Protocolo),
                            Some(entrada) => Pedido::Comando { conexao: self.conexao, entrada },
                        },
                        // Cópia do tamanho exato: o quadro lido segura o buffer inteiro da conexão.
                        Message::Binary(quadro) => {
                            Pedido::Audio { conexao: self.conexao, quadro: Bytes::copy_from_slice(&quadro) }
                        }
                        Message::Ping(_) | Message::Pong(_) => continue,
                        Message::Close(_) => return None,
                    };
                    porta.send(pedido).await.ok()?;
                }
                _ = ping.tick() => {
                    if !self.envia(Message::Ping(Bytes::new())).await {
                        return None;
                    }
                }
                () = sleep_until(ouvido + self.ajustes.silencio) => return None,
            }
        }
    }

    async fn envia(&mut self, quadro: Message) -> bool {
        matches!(timeout(self.ajustes.envio, self.fio.send(quadro)).await, Ok(Ok(())))
    }

    /// Fecha e espera um instante o outro lado fechar também: cortar com dados por ler apagaria o aviso.
    async fn despede(mut self, aviso: Option<Codigo>) {
        if let Some(codigo) = aviso {
            self.envia(Message::text(codigo.texto())).await;
        }
        if self.envia(Message::Close(None)).await {
            let _ = timeout(DESPEDIDA, async { while let Some(Ok(_)) = self.fio.recv().await {} }).await;
        }
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn endereco_vem_do_proxy_so_quando_ele_e_local() {
        let mut h = HeaderMap::new();
        h.insert("x-forwarded-for", "198.51.100.9, 203.0.113.7".parse().unwrap());
        let local = "127.0.0.1:1".parse().unwrap();
        let fora = "192.0.2.4:1".parse().unwrap();
        assert_eq!(endereco(local, &h), "203.0.113.7".parse::<IpAddr>().unwrap());
        assert_eq!(endereco(fora, &h), "192.0.2.4".parse::<IpAddr>().unwrap());
    }
}
