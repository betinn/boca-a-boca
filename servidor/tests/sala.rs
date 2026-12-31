//! Entrada, dono, quedas, prazos e tetos.

mod comum;

use std::time::Duration;

use boca_a_boca::ajustes::Ajustes;
use boca_a_boca::rede::MAX_QUADRO;
use comum::*;
use serde_json::json;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;
use tokio::time::{Instant, sleep};

const fn ms(n: u64) -> Duration {
    Duration::from_millis(n)
}

async fn erro_de(s: &Servidor, primeira: serde_json::Value) -> Option<String> {
    let mut c = s.liga().await;
    c.manda(primeira).await;
    c.fim().await
}

// ── Entrada ─────────────────────────────────────────────────────────

#[tokio::test]
async fn sala_nova_e_codigo_escrito_de_qualquer_jeito() {
    let s = sobe(Ajustes::default()).await;
    let (dono, codigo) = s.cria(0).await;
    let (bicho, numero) = codigo.split_once('-').unwrap();
    assert!((4..=5).contains(&bicho.len()) && numero.len() == 3);
    let r = &dono.retrato;
    assert_eq!((&r["eu"], &r["dono"], &r["fase"]), (&json!(0), &json!(0), &json!("sala")));
    assert_eq!(r["jogadores"], json!([{"k": 0, "nome": "J0", "on": true, "pronto": false, "joga": true}]));
    let escrito = codigo.to_lowercase().replace('-', "");
    assert_eq!(s.entra(&escrito, 1).await.retrato["eu"], 1);
    assert!(!dono.textos.iter().any(|t| t.contains(&id(0))), "o id não sai do servidor");
}

#[tokio::test]
async fn entradas_recusadas() {
    let s = sobe(Ajustes::default()).await;
    let recusa = async |v| erro_de(&s, v).await.unwrap_or_default();
    assert_eq!(
        recusa(json!({"t": "entrar", "sala": "NADA-000", "id": id(1), "nome": "Bia"})).await,
        "sala_inexistente"
    );
    for nome in ["", "   ", "dez letras", "a\nb"] {
        assert_eq!(recusa(json!({"t": "criar", "id": id(1), "nome": nome})).await, "nome");
    }
    for errada in [
        json!({"t": "criar", "id": "curto", "nome": "Bia"}),
        json!({"t": "criar", "nome": "Bia"}),
        json!({"t": "seguir"}),
        json!({"t": "outra"}),
        json!(["criar"]),
        json!(3),
    ] {
        assert_eq!(recusa(errada).await, "protocolo");
    }
    assert_eq!(s.casa.salas.abertas(), 0);
    let mut c = s.liga().await;
    c.manda(json!({"t": "criar", "id": id(1), "nome": "  Zé ção  "})).await;
    c.ate(|r| r["jogadores"][0]["nome"] == "Zé ção").await;
}

#[tokio::test]
async fn sala_cheia_e_em_jogo() {
    let s = sobe(Ajustes::default()).await;
    let (mut mesa, codigo) = s.sala(8).await;
    assert_eq!(s.pede_entrada(&codigo, 8).await.fim().await.as_deref(), Some("sala_cheia"));
    mesa[0].manda(json!({"t": "comecar"})).await;
    todos_na(&mut mesa, "gravar").await;
    assert_eq!(mesa[7].meus().len(), 7);
    assert_eq!(s.pede_entrada(&codigo, 8).await.fim().await.as_deref(), Some("em_jogo"));
}

#[tokio::test]
async fn so_o_dono_comeca_e_so_com_tres() {
    let s = sobe(Ajustes::default()).await;
    let (mut mesa, codigo) = s.sala(2).await;
    mesa[0].manda(json!({"t": "comecar"})).await;
    assert!(mesa[0].calado(ms(100)).await);
    mesa.push(s.entra(&codigo, 2).await);
    mesa[1].manda(json!({"t": "comecar"})).await;
    mesa[0].ate(|r| r["jogadores"].as_array().unwrap().len() == 3).await;
    assert!(mesa[0].calado(ms(100)).await);
    mesa[0].manda(json!({"t": "comecar"})).await;
    todos_na(&mut mesa, "gravar").await;
}

#[tokio::test]
async fn dono_tira_jogador_e_o_lugar_fica_livre() {
    let s = sobe(Ajustes::default()).await;
    let (mut mesa, codigo) = s.sala(3).await;
    mesa[2].manda(json!({"t": "tirar", "k": 1})).await; // não é o dono
    mesa[0].manda(json!({"t": "tirar", "k": 0})).await; // nem ele mesmo
    mesa[0].manda(json!({"t": "tirar", "k": 1})).await;
    assert_eq!(mesa[1].fim().await.as_deref(), Some("tirado"));
    mesa[0].ate(|r| r["jogadores"].as_array().unwrap().len() == 2).await;
    assert_eq!(mesa[0].retrato["jogadores"][1]["k"], 2);
    assert_eq!(s.entra(&codigo, 7).await.retrato["eu"], 1);
}

#[tokio::test]
async fn segunda_conexao_do_mesmo_aparelho_vale() {
    let s = sobe(Ajustes::default()).await;
    let (mut mesa, codigo) = s.partida(3).await;
    let mut nova = s.entra(&codigo, 1).await;
    assert_eq!(mesa[1].fim().await.as_deref(), Some("outra_conexao"));
    // O fim da antiga não derruba a nova.
    sleep(ms(50)).await;
    nova.grava_tudo().await;
    nova.ate(|r| r["jogadores"][1]["pronto"] == true && r["jogadores"][1]["on"] == true).await;
}

// ── Dono e quedas ───────────────────────────────────────────────────

#[tokio::test]
async fn dono_que_cai_passa_o_cargo_e_nao_recebe_de_volta() {
    let s = sobe(Ajustes { dono: ms(150), ..Ajustes::default() }).await;
    let (mut mesa, codigo) = s.partida(3).await;
    drop(mesa.remove(0));
    mesa[0].ate(|r| r["jogadores"][0]["on"] == false).await;
    assert_eq!(mesa[0].retrato["dono"], 0, "ainda no prazo");
    mesa[0].ate(|r| r["dono"] == 1).await;
    let volta = s.entra(&codigo, 0).await;
    assert_eq!((&volta.retrato["dono"], &volta.retrato["eu"]), (&json!(1), &json!(0)));
    mesa[0].manda(json!({"t": "seguir"})).await;
    mesa[0].ate(|r| r["fase"] == "noar").await;
}

#[tokio::test]
async fn dono_que_volta_no_prazo_continua_dono() {
    let s = sobe(Ajustes { dono: ms(300), ..Ajustes::default() }).await;
    let (mut mesa, codigo) = s.sala(3).await;
    drop(mesa.remove(0));
    mesa[0].ate(|r| r["jogadores"][0]["on"] == false).await;
    let volta = s.entra(&codigo, 0).await;
    sleep(ms(400)).await;
    assert_eq!(volta.retrato["dono"], 0);
    assert_eq!(s.entra(&codigo, 5).await.retrato["dono"], 0);
}

#[tokio::test]
async fn dono_que_sai_passa_o_cargo_na_hora() {
    let s = sobe(Ajustes::default()).await;
    let (mut mesa, _) = s.sala(3).await;
    mesa[0].manda(json!({"t": "sair"})).await;
    assert_eq!(mesa[0].fim().await, None);
    mesa[1].ate(|r| r["dono"] == 1 && r["jogadores"].as_array().unwrap().len() == 2).await;
}

#[tokio::test]
async fn quem_cai_na_sala_perde_o_lugar_depois_do_prazo() {
    let s = sobe(Ajustes { queda: ms(150), ..Ajustes::default() }).await;
    let (mut mesa, _) = s.sala(3).await;
    drop(mesa.remove(1));
    mesa[0].ate(|r| r["jogadores"][1]["on"] == false).await;
    mesa[0].ate(|r| r["jogadores"].as_array().unwrap().len() == 2).await;
}

#[tokio::test]
async fn sala_vazia_expira_e_a_de_partida_dura_mais() {
    let s = sobe(Ajustes { vazia_parada: ms(150), vazia_em_jogo: ms(600), ..Ajustes::default() }).await;
    let (dono, parada) = s.cria(0).await;
    let (mesa, em_jogo) = s.partida(3).await;
    drop(dono);
    drop(mesa);
    sleep(ms(350)).await;
    assert_eq!(s.pede_entrada(&parada, 0).await.fim().await.as_deref(), Some("sala_inexistente"));
    let volta = s.entra(&em_jogo, 1).await;
    // Com alguém de volta o relógio para.
    sleep(ms(700)).await;
    assert_eq!(s.casa.salas.abertas(), 1);
    drop(volta);
    sleep(ms(800)).await;
    assert_eq!(s.casa.salas.abertas(), 0);
}

#[tokio::test]
async fn sala_tem_vida_maxima_mesmo_com_gente() {
    let s = sobe(Ajustes { vida: ms(300), ..Ajustes::default() }).await;
    let (mut mesa, _) = s.sala(3).await;
    assert_eq!(mesa[2].fim().await.as_deref(), Some("sala_inexistente"));
    assert_eq!(s.casa.salas.abertas(), 0);
}

#[tokio::test]
async fn todos_sairem_da_partida_fecha_a_sala() {
    let s = sobe(Ajustes::default()).await;
    let (mut mesa, _) = s.partida(3).await;
    for c in &mut mesa {
        c.manda(json!({"t": "sair"})).await;
        c.fim().await;
    }
    sleep(ms(50)).await;
    assert_eq!(s.casa.salas.abertas(), 0);
}

// ── Tetos ───────────────────────────────────────────────────────────

#[tokio::test]
async fn teto_de_salas() {
    let s = sobe(Ajustes { conexoes_por_ip: 50, ..Ajustes::default() }).await;
    let mut donos = Vec::new();
    for n in 0..16 {
        donos.push(s.cria(n).await);
    }
    assert_eq!(erro_de(&s, json!({"t": "criar", "id": id(99), "nome": "Bia"})).await.as_deref(), Some("lotado"));
}

#[tokio::test]
async fn teto_de_conexoes_por_ip() {
    let s = sobe(Ajustes::default()).await;
    let mut ligados = Vec::new();
    for _ in 0..16 {
        ligados.push(s.tenta(Some("203.0.113.7"), None).await.unwrap());
    }
    assert_eq!(s.tenta(Some("203.0.113.7"), None).await.err(), Some(429));
    // O que o cliente inventa antes do proxy não conta: vale o último endereço da lista.
    assert_eq!(s.tenta(Some("198.51.100.1, 203.0.113.7"), None).await.err(), Some(429));
    assert!(s.tenta(Some("203.0.113.8"), None).await.is_ok());
    drop(ligados.pop());
    sleep(ms(100)).await;
    assert!(s.tenta(Some("203.0.113.7"), None).await.is_ok());
}

#[tokio::test]
async fn teto_de_conexoes_no_total() {
    let s = sobe(Ajustes { conexoes: 2, ..Ajustes::default() }).await;
    let _dois = (s.liga().await, s.liga().await);
    assert_eq!(s.tenta(Some("203.0.113.8"), None).await.err(), Some(429));
}

#[tokio::test]
async fn teto_de_tentativas_de_sala() {
    let s = sobe(Ajustes { janela_de_erros: ms(1500), ..Ajustes::default() }).await;
    let (_dono, codigo) = s.cria(0).await;
    let tenta = json!({"t": "entrar", "sala": "NADA-000", "id": id(1), "nome": "Bia"});
    let inicio = Instant::now();
    for _ in 0..20 {
        assert_eq!(erro_de(&s, tenta.clone()).await.as_deref(), Some("sala_inexistente"));
    }
    assert!(inicio.elapsed() < ms(1500), "máquina lenta demais para este teste");
    assert_eq!(s.pede_entrada(&codigo, 1).await.fim().await.as_deref(), Some("muitas_tentativas"));
    sleep(ms(1600)).await;
    s.entra(&codigo, 1).await;
}

#[tokio::test]
async fn rajada_de_mensagens_derruba() {
    let s = sobe(Ajustes::default()).await;
    let (mut mesa, _) = s.sala(3).await;
    for _ in 0..55 {
        mesa[1].manda(json!({"t": "tocar"})).await;
    }
    assert!(mesa[1].calado(ms(100)).await, "a rajada permitida passa");
    for _ in 0..80 {
        mesa[1].manda(json!({"t": "tocar"})).await;
    }
    mesa[1].fim().await;
    mesa[0].ate(|r| r["jogadores"][1]["on"] == false).await;
}

#[tokio::test]
async fn json_grande_ou_torto_derruba() {
    let s = sobe(Ajustes::default()).await;
    let (mut mesa, _) = s.sala(3).await;
    let recheio = |n: usize| json!({"t": "tocar", "x": "a".repeat(n)}).to_string();
    mesa[1].texto(&recheio(4000)).await;
    assert!(mesa[1].calado(ms(100)).await);
    mesa[1].texto(&recheio(4096)).await;
    assert_eq!(mesa[1].fim().await.as_deref(), Some("protocolo"));
    mesa[2].texto("{\"t\":").await;
    assert_eq!(mesa[2].fim().await.as_deref(), Some("protocolo"));
}

#[tokio::test]
async fn quadro_grande_derruba() {
    let s = sobe(Ajustes::default()).await;
    let (mut mesa, _) = s.sala(3).await;
    mesa[1].binario(vec![1; MAX_QUADRO]).await;
    assert!(mesa[1].calado(ms(100)).await, "no limite, só é ignorado");
    mesa[1].binario(vec![1; MAX_QUADRO + 1]).await;
    mesa[1].fim().await;
    mesa[0].ate(|r| r["jogadores"][1]["on"] == false).await;
}

#[tokio::test]
async fn quem_nao_se_apresenta_e_desligado() {
    let s = sobe(Ajustes { primeira: ms(100), ..Ajustes::default() }).await;
    assert_eq!(s.liga().await.fim().await, None);
}

#[tokio::test]
async fn quem_nao_responde_ao_ping_e_desligado() {
    let s = sobe(Ajustes { ping: ms(50), silencio: ms(300), ..Ajustes::default() }).await;
    let (mut dono, codigo) = s.cria(0).await;
    // Este não lê nada, então nem o pong sai.
    let mudo = s.entra(&codigo, 1).await;
    dono.ate(|r| r["jogadores"][1]["on"] == true).await;
    dono.ate(|r| r["jogadores"][1]["on"] == false).await;
    // Quem lê responde sozinho e continua ligado.
    assert!(dono.calado(ms(600)).await);
    drop(mudo);
}

#[tokio::test]
async fn origem_de_outro_site_e_recusada_quando_ha_lista() {
    let s = sobe(Ajustes { origens: vec!["https://jogo.test".into()], ..Ajustes::default() }).await;
    assert_eq!(s.tenta(None, None).await.err(), Some(403));
    assert_eq!(s.tenta(None, Some("https://outro.test")).await.err(), Some(403));
    assert!(s.tenta(None, Some("https://jogo.test")).await.is_ok());
}

// ── HTTP ────────────────────────────────────────────────────────────

#[tokio::test]
async fn saude_e_versao() {
    let s = sobe(Ajustes::default()).await;
    let pega = async |caminho: &str| {
        let mut fio = TcpStream::connect(s.porta).await.unwrap();
        let pedido = format!("GET {caminho} HTTP/1.1\r\nhost: x\r\nconnection: close\r\n\r\n");
        fio.write_all(pedido.as_bytes()).await.unwrap();
        let mut resposta = String::new();
        fio.read_to_string(&mut resposta).await.unwrap();
        resposta
    };
    let saude = pega("/saude").await;
    assert!(saude.starts_with("HTTP/1.1 200") && saude.ends_with("\r\n\r\nok"));
    assert!(pega("/versao").await.ends_with(boca_a_boca::rede::VERSAO));
}
