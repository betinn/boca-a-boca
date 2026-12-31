//! O servidor de verdade numa porta livre e celulares de mentira falando WebSocket.

#![allow(dead_code)]

use std::net::SocketAddr;
use std::time::Duration;

use boca_a_boca::ajustes::Ajustes;
use boca_a_boca::rede::Casa;
use futures_util::{SinkExt, StreamExt};
use serde_json::{Value, json};
use tokio::net::{TcpListener, TcpStream};
use tokio::time::timeout;
use tokio_tungstenite::tungstenite::client::IntoClientRequest;
use tokio_tungstenite::tungstenite::{Error, Message};
use tokio_tungstenite::{MaybeTlsStream, WebSocketStream, connect_async};

pub const ESPERA: Duration = Duration::from_secs(10);

pub struct Servidor {
    pub porta: SocketAddr,
    pub casa: Casa,
}

pub async fn sobe(ajustes: Ajustes) -> Servidor {
    let ouve = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let porta = ouve.local_addr().unwrap();
    let casa = Casa::nova(ajustes);
    let app = casa.clone().rotas().into_make_service_with_connect_info::<SocketAddr>();
    tokio::spawn(async move { axum::serve(ouve, app).await });
    Servidor { porta, casa }
}

pub fn id(n: usize) -> String {
    format!("{n:032x}")
}

impl Servidor {
    /// `de` vai no `X-Forwarded-For`; `origem`, no `Origin`.
    pub async fn tenta(&self, de: Option<&str>, origem: Option<&str>) -> Result<Celular, u16> {
        let mut pedido = format!("ws://{}/ws", self.porta).into_client_request().unwrap();
        for (nome, valor) in [("x-forwarded-for", de), ("origin", origem)] {
            if let Some(valor) = valor {
                pedido.headers_mut().insert(nome, valor.parse().unwrap());
            }
        }
        match timeout(ESPERA, connect_async(pedido)).await.expect("conexão demorou") {
            Ok((fio, _)) => Ok(Celular { fio, retrato: Value::Null, textos: vec![], quadros: vec![] }),
            Err(Error::Http(resposta)) => Err(resposta.status().as_u16()),
            Err(outro) => panic!("conexão falhou: {outro}"),
        }
    }

    pub async fn liga(&self) -> Celular {
        self.tenta(None, None).await.unwrap()
    }

    pub async fn cria(&self, n: usize) -> (Celular, String) {
        let mut c = self.liga().await;
        c.manda(json!({"t": "criar", "id": id(n), "nome": format!("J{n}")})).await;
        c.ate(|_| true).await;
        let codigo = c.retrato["codigo"].as_str().unwrap().to_owned();
        (c, codigo)
    }

    pub async fn pede_entrada(&self, codigo: &str, n: usize) -> Celular {
        let mut c = self.liga().await;
        c.manda(json!({"t": "entrar", "sala": codigo, "id": id(n), "nome": format!("J{n}")})).await;
        c
    }

    pub async fn entra(&self, codigo: &str, n: usize) -> Celular {
        let mut c = self.pede_entrada(codigo, n).await;
        c.ate(|_| true).await;
        c
    }

    /// Uma sala com `n` pessoas, ainda por começar.
    pub async fn sala(&self, n: usize) -> (Vec<Celular>, String) {
        let (dono, codigo) = self.cria(0).await;
        let mut mesa = vec![dono];
        for k in 1..n {
            mesa.push(self.entra(&codigo, k).await);
        }
        todos(&mut mesa, |r| r["jogadores"].as_array().unwrap().len() == n).await;
        (mesa, codigo)
    }

    /// Uma sala com a partida começada.
    pub async fn partida(&self, n: usize) -> (Vec<Celular>, String) {
        let (mut mesa, codigo) = self.sala(n).await;
        mesa[0].manda(json!({"t": "comecar"})).await;
        todos_na(&mut mesa, "gravar").await;
        (mesa, codigo)
    }
}

pub struct Celular {
    fio: WebSocketStream<MaybeTlsStream<TcpStream>>,
    /// O último recebido.
    pub retrato: Value,
    /// Tudo o que chegou em texto, cru.
    pub textos: Vec<String>,
    /// Quadros de áudio que chegaram.
    pub quadros: Vec<Vec<u8>>,
}

pub enum Veio {
    Retrato,
    Quadro,
    Erro(String),
    Fechou,
}

impl Celular {
    pub async fn manda(&mut self, v: Value) {
        self.texto(&v.to_string()).await;
    }

    /// Pode falhar: às vezes o servidor já fechou de propósito.
    pub async fn texto(&mut self, texto: &str) {
        let _ = self.fio.send(Message::text(texto)).await;
    }

    pub async fn binario(&mut self, bytes: Vec<u8>) {
        let _ = self.fio.send(Message::binary(bytes)).await;
    }

    pub async fn recebe(&mut self) -> Veio {
        loop {
            match timeout(ESPERA, self.fio.next()).await.expect("o servidor ficou calado") {
                Some(Ok(Message::Text(texto))) => {
                    self.textos.push(texto.to_string());
                    let v: Value = serde_json::from_str(&texto).unwrap();
                    if v["t"] == "erro" {
                        return Veio::Erro(v["cod"].as_str().unwrap().to_owned());
                    }
                    assert_eq!(v["t"], "sala");
                    self.retrato = v;
                    return Veio::Retrato;
                }
                Some(Ok(Message::Binary(bytes))) => {
                    self.quadros.push(bytes.to_vec());
                    return Veio::Quadro;
                }
                Some(Ok(Message::Close(_)) | Err(_)) | None => return Veio::Fechou,
                Some(Ok(_)) => {}
            }
        }
    }

    /// Lê até chegar um retrato que sirva.
    pub async fn ate(&mut self, serve: impl Fn(&Value) -> bool) {
        loop {
            match self.recebe().await {
                Veio::Retrato if serve(&self.retrato) => return,
                Veio::Retrato | Veio::Quadro => {}
                Veio::Erro(cod) => panic!("erro {cod}"),
                Veio::Fechou => panic!("o servidor fechou; último retrato: {}", self.retrato),
            }
        }
    }

    pub async fn ate_quadros(&mut self, quantos: usize) {
        while self.quadros.len() < quantos {
            match self.recebe().await {
                Veio::Retrato | Veio::Quadro => {}
                _ => panic!("fechou antes dos quadros"),
            }
        }
    }

    /// Lê até a conexão fechar. Devolve o aviso de erro que veio antes, se veio.
    pub async fn fim(&mut self) -> Option<String> {
        let mut erro = None;
        loop {
            match self.recebe().await {
                Veio::Erro(cod) => erro = Some(cod),
                Veio::Fechou => return erro,
                _ => {}
            }
        }
    }

    /// Verdadeiro se não chega nada nesse tempo.
    pub async fn calado(&mut self, por: Duration) -> bool {
        let chega = async { while let Some(Ok(Message::Ping(_) | Message::Pong(_))) = self.fio.next().await {} };
        timeout(por, chega).await.is_err()
    }

    pub fn meus(&self) -> Vec<(u8, u8)> {
        let numero = |v: &Value| v.as_u64().unwrap() as u8;
        self.retrato["meus"].as_array().unwrap().iter().map(|m| (numero(&m["frase"]), numero(&m["pedaco"]))).collect()
    }

    /// Manda todos os seus pedaços e fica pronto.
    pub async fn grava_tudo(&mut self) {
        for (f, p) in self.meus() {
            self.binario(pedaco(f, p)).await;
        }
        self.ate(|r| r["meus"].as_array().is_some_and(|m| m.iter().all(|m| m["ok"] == true))).await;
        self.manda(json!({"t": "pronto"})).await;
    }
}

/// Um pedaço de áudio reconhecível.
pub fn pedaco(frase: u8, pedaco: u8) -> Vec<u8> {
    let mut quadro = vec![1, frase, pedaco];
    quadro.resize(3 + 200, frase * 16 + pedaco);
    quadro
}

pub async fn todos(mesa: &mut [Celular], serve: impl Fn(&Value) -> bool) {
    for c in mesa {
        if c.retrato.is_null() || !serve(&c.retrato) {
            c.ate(&serve).await;
        }
    }
}

pub async fn todos_na(mesa: &mut [Celular], fase: &str) {
    todos(mesa, |r| r["fase"] == fase).await;
}

/// Leva a partida da fase `gravar` até a pedida, na mesma rodada, com o dono em `mesa[0]`.
pub async fn leva_ate(mesa: &mut [Celular], fase: &str) {
    if fase == "gravar" {
        return;
    }
    for c in mesa.iter_mut() {
        c.grava_tudo().await;
    }
    todos_na(mesa, "noar").await;
    for proxima in ["palpite", "revela", "placar"] {
        if mesa[0].retrato["fase"] == fase {
            return;
        }
        while mesa[0].retrato["fase"] != proxima {
            mesa[0].manda(json!({"t": "seguir"})).await;
            mesa[0].ate(|_| true).await;
        }
        todos_na(mesa, proxima).await;
    }
    assert_eq!(mesa[0].retrato["fase"], fase);
}
