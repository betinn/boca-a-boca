//! Partidas de ponta a ponta, por WebSocket.

mod comum;

use std::collections::HashSet;

use boca_a_boca::ajustes::Ajustes;
use boca_a_boca::regras::{TONS, limpar, pontuar};
use comum::*;
use serde_json::{Value, json};

fn lista(v: &Value) -> &Vec<Value> {
    v.as_array().unwrap_or_else(|| panic!("esperava lista: {v}"))
}

fn num(v: &Value) -> usize {
    v.as_u64().unwrap_or_else(|| panic!("esperava número: {v}")) as usize
}

async fn partida_completa(n: usize) {
    // O teste joga em um segundo o que gente leva meia hora: a rajada permitida é maior.
    let s = sobe(Ajustes { rajada: 500.0, ..Ajustes::default() }).await;
    let (mut mesa, _) = s.partida(n).await;
    let pedacos = if n <= 5 { 4 } else { n - 1 };
    let mut totais = vec![0; n];
    let mut toque = 0;
    // O texto de cada rodada, montado com os pedaços de todos, para conferir com a revelação.
    let mut textos: Vec<Vec<String>> = Vec::new();

    for rodada in 0..3 {
        let mut partes = vec![vec![String::new(); pedacos]; n];
        for c in &mesa {
            let r = &c.retrato;
            assert_eq!((num(&r["rodada"]), num(&r["rodadas"])), (rodada, 3));
            assert!(r["frases"].is_null() && r["pontos"].is_null() && r["fitas"].is_null());
            assert_eq!(lista(&r["meus"]).len(), pedacos, "todos gravam a mesma quantidade");
            for m in lista(&r["meus"]) {
                assert_eq!(m["ok"], false);
                assert!(TONS.contains(&m["tom"].as_str().unwrap()));
                partes[num(&m["frase"])][num(&m["pedaco"])] = m["txt"].as_str().unwrap().to_owned();
            }
        }
        assert!(partes.iter().flatten().all(|p| !p.is_empty()), "todo pedaço tem dono");

        for c in &mut mesa {
            c.quadros.clear();
        }
        // Pronto sem ter mandado tudo não vale.
        mesa[1].manda(json!({"t": "pronto"})).await;
        for c in &mut mesa {
            c.grava_tudo().await;
        }
        todos_na(&mut mesa, "noar").await;
        toque += 1;
        for c in &mut mesa {
            c.ate_quadros(n * pedacos).await;
            let chegaram: Vec<_> = c.quadros.iter().map(|q| (q[1], q[2])).collect();
            assert!(chegaram.is_sorted(), "na ordem das fitas");
            assert!(c.quadros.iter().all(|q| *q == pedaco(q[1], q[2])));
            assert_eq!(chegaram.len(), n * pedacos);
            assert_eq!((num(&c.retrato["cursor"]), num(&c.retrato["toque"])), (0, toque));
            assert!(c.retrato["jogadores"].as_array().unwrap().iter().all(|j| j["pronto"] == false));
            let frases = lista(&c.retrato["frases"]);
            assert_eq!(frases.len(), n);
            for f in frases {
                assert!(f["texto"].is_null() && f["palpites"].is_null());
                assert!(lista(&f["pedacos"]).iter().all(|p| p["tem"] == true && p["txt"].is_null()));
                let tons: HashSet<_> = lista(&f["pedacos"]).iter().map(|p| p["tom"].as_str().unwrap()).collect();
                assert_eq!(tons.len(), pedacos, "tom repetido na frase");
                assert_eq!(f["fora"].is_null(), n == 3);
            }
        }

        // De novo: só o dono manda.
        mesa[1].manda(json!({"t": "tocar"})).await;
        mesa[1].manda(json!({"t": "seguir"})).await;
        mesa[0].manda(json!({"t": "tocar"})).await;
        toque += 1;
        todos(&mut mesa, |r| num(&r["toque"]) == toque).await;
        for cursor in 1..n {
            assert_eq!(num(&mesa[0].retrato["cursor"]), cursor - 1);
            // Repetido por engano: o segundo diz de onde queria sair e não pula fita.
            let segue = json!({"t": "seguir", "fase": "noar", "cursor": cursor - 1});
            mesa[0].manda(segue.clone()).await;
            mesa[0].manda(segue).await;
            toque += 1;
            todos(&mut mesa, |r| r["toque"] == toque).await;
        }
        mesa[0].manda(json!({"t": "seguir"})).await;
        todos_na(&mut mesa, "palpite").await;

        // O jogador 0 acerta tudo, o 1 acerta fora de ordem e sem acento, o 2 deixa em branco, os outros erram uma.
        let inteiras: Vec<String> = mesa[0].retrato["frases"]
            .as_array()
            .unwrap()
            .iter()
            .enumerate()
            .map(|(f, _)| frase_de(&partes[f]))
            .collect();
        let palpite = |j: usize, f: usize| match j {
            0 => inteiras[f].to_uppercase(),
            1 => limpar(&inteiras[f]).into_iter().rev().collect::<Vec<_>>().join(" "),
            2 => String::new(),
            _ => format!("xilofone {}", inteiras[f]),
        };
        for (j, c) in mesa.iter_mut().enumerate() {
            let textos: Vec<_> = (0..n).map(|f| palpite(j, f)).collect();
            c.manda(json!({"t": "palpites", "textos": textos})).await;
        }
        todos_na(&mut mesa, "revela").await;
        toque += 1;

        let mut ganhos = vec![0; n];
        for (f, frase) in lista(&mesa[0].retrato["frases"]).iter().enumerate() {
            assert_eq!(frase["texto"], inteiras[f]);
            for (p, pedaco) in lista(&frase["pedacos"]).iter().enumerate() {
                assert_eq!(pedaco["txt"], partes[f][p]);
            }
            let palpites = lista(&frase["palpites"]);
            assert_eq!(palpites.len(), n);
            for (j, p) in palpites.iter().enumerate() {
                let mult = if frase["fora"] == j { 2 } else { 1 };
                let certas = pontuar(&inteiras[f], &palpite(j, f)).certas as usize;
                assert_eq!((num(&p["k"]), num(&p["mult"]), num(&p["pts"])), (j, mult, certas * mult));
                assert_eq!(lista(&p["palavras"]).iter().filter(|w| w["ok"] == true).count(), certas);
                ganhos[j] += certas * mult;
            }
            assert_eq!(lista(&palpites[2]["palavras"]).len(), 0);
        }
        textos.push(inteiras);
        assert!(ganhos[0] > 0 && ganhos[2] == 0);

        for _ in 0..n {
            mesa[0].manda(json!({"t": "seguir"})).await;
        }
        toque += n - 1;
        todos_na(&mut mesa, "placar").await;
        let pontos = lista(&mesa[1].retrato["pontos"]);
        for linha in pontos {
            let k = num(&linha["k"]);
            totais[k] += ganhos[k];
            assert_eq!((num(&linha["pontos"]), num(&linha["ganho"])), (totais[k], ganhos[k]));
        }
        assert!(pontos.is_sorted_by_key(|l| std::cmp::Reverse(num(&l["pontos"]))));

        mesa[0].manda(json!({"t": "seguir"})).await;
        todos(&mut mesa, |r| r["fase"] != "placar").await;
    }

    // Voto.
    todos_na(&mut mesa, "voto").await;
    let fitas = lista(&mesa[0].retrato["fitas"]).clone();
    assert_eq!(fitas.len(), 3 * n);
    for (i, fita) in fitas.iter().enumerate() {
        assert_eq!((num(&fita["i"]), num(&fita["rodada"]), num(&fita["frase"])), (i, i / n, i % n));
        assert_eq!(fita["texto"], textos[i / n][i % n]);
    }
    assert!(mesa[0].retrato["votos"].is_null());
    mesa[1].manda(json!({"t": "voto", "i": 3 * n})).await; // fora da lista: ignorado
    for c in &mut mesa {
        c.manda(json!({"t": "voto", "i": n + 1})).await;
    }
    todos_na(&mut mesa, "final").await;
    let r = &mesa[0].retrato;
    assert_eq!((num(&r["melhor"]), num(&r["votos"][n + 1])), (n + 1, n));
    assert_eq!(lista(&r["votos"]).iter().map(num).sum::<usize>(), n);
    assert_eq!(num(&r["pontos"][0]["pontos"]), *totais.iter().max().unwrap());

    // Nenhuma frase saiu antes da hora, em mensagem nenhuma.
    for c in &mesa {
        for cru in &c.textos {
            let r: Value = serde_json::from_str(cru).unwrap();
            if ["gravar", "noar", "palpite"].contains(&r["fase"].as_str().unwrap()) {
                assert!(!textos.iter().flatten().any(|t| cru.contains(t)), "vazou: {cru}");
            }
        }
    }
}

/// Junta os pedaços procurando no banco a frase que dá neles.
fn frase_de(partes: &[String]) -> String {
    let banco = &*boca_a_boca::frases::BANCO;
    banco
        .curtas
        .iter()
        .chain(&banco.longas)
        .map(|m| boca_a_boca::frases::cortar(m, partes.len()))
        .find(|c| c.pedacos == partes)
        .expect("pedaços de frase nenhuma")
        .texto
}

#[tokio::test]
async fn partida_de_tres() {
    partida_completa(3).await;
}

#[tokio::test]
async fn partida_de_quatro() {
    partida_completa(4).await;
}

#[tokio::test]
async fn partida_de_oito() {
    partida_completa(8).await;
}

#[tokio::test]
async fn volta_no_meio_de_cada_fase() {
    let s = sobe(Ajustes::default()).await;
    for fase in ["gravar", "noar", "palpite", "revela", "placar"] {
        let (mut mesa, codigo) = s.partida(4).await;
        leva_ate(&mut mesa, fase).await;
        drop(mesa.pop());
        mesa[0].ate(|r| r["jogadores"][3]["on"] == false).await;
        assert_eq!(mesa[0].retrato["fase"], fase, "quem caiu não muda a fase");

        let mut volta = s.liga().await;
        // O nome é ignorado na volta, até um que não valeria.
        volta.manda(json!({"t": "entrar", "sala": codigo, "id": id(3), "nome": ""})).await;
        volta.ate(|_| true).await;
        assert_eq!(volta.retrato["fase"], fase);
        assert_eq!((num(&volta.retrato["eu"]), &volta.retrato["jogadores"][3]["nome"]), (3, &json!("J3")));
        mesa[0].ate(|r| r["jogadores"][3]["on"] == true).await;
        if ["noar", "palpite", "revela"].contains(&fase) {
            volta.ate_quadros(16).await;
        } else {
            assert!(volta.calado(std::time::Duration::from_millis(100)).await);
            assert!(volta.quadros.is_empty());
        }
        if fase == "gravar" {
            // Continua de onde parou, com os mesmos pedaços.
            assert_eq!(volta.meus().len(), 4);
            mesa.push(volta);
            leva_ate(&mut mesa, "noar").await;
        }
    }
}

#[tokio::test]
async fn volta_na_gravacao_lembra_o_que_ja_foi_mandado() {
    let s = sobe(Ajustes::default()).await;
    let (mut mesa, codigo) = s.partida(3).await;
    let (f, p) = mesa[2].meus()[1];
    mesa[2].binario(pedaco(f, p)).await;
    mesa[2].ate(|r| r["meus"][1]["ok"] == true).await;
    drop(mesa.pop());
    let volta = s.entra(&codigo, 2).await;
    let oks: Vec<_> = lista(&volta.retrato["meus"]).iter().map(|m| m["ok"] == true).collect();
    assert_eq!(oks, [false, true, false, false]);
}

#[tokio::test]
async fn volta_no_voto_e_na_final() {
    let s = sobe(Ajustes::default()).await;
    let (mut mesa, codigo) = s.partida(3).await;
    ate_o_voto(&mut mesa).await;
    drop(mesa.pop());
    let volta = s.entra(&codigo, 2).await;
    assert_eq!((&volta.retrato["fase"], lista(&volta.retrato["fitas"]).len()), (&json!("voto"), 9));
    mesa.push(volta);
    for c in &mut mesa {
        c.manda(json!({"t": "voto", "i": 0})).await;
    }
    todos_na(&mut mesa, "final").await;
    drop(mesa.pop());
    let mut volta = s.entra(&codigo, 2).await;
    assert_eq!(volta.retrato["fase"], "final");
    assert_eq!(volta.retrato["jogadores"][2]["joga"], true);
    assert!(volta.calado(std::time::Duration::from_millis(100)).await, "não há mais áudio");
}

/// Passa a partida inteira sem ninguém gravar nada, só com o `seguir` do dono.
async fn ate_o_voto(mesa: &mut [Celular]) {
    while mesa[0].retrato["fase"] != "voto" {
        mesa[0].manda(json!({"t": "seguir"})).await;
        mesa[0].ate(|_| true).await;
    }
    todos_na(mesa, "voto").await;
}

#[tokio::test]
async fn seguir_sem_esperar_vira_silencio_e_zero() {
    let s = sobe(Ajustes::default()).await;
    let (mut mesa, _) = s.partida(4).await;
    let faltam: HashSet<_> = mesa[3].meus().into_iter().collect();
    for c in &mut mesa[..3] {
        c.grava_tudo().await;
    }
    mesa[0].ate(|r| r["jogadores"][2]["pronto"] == true).await;
    assert_eq!(mesa[0].retrato["fase"], "gravar");
    mesa[0].manda(json!({"t": "seguir"})).await;
    todos_na(&mut mesa, "noar").await;
    for c in &mut mesa {
        c.ate_quadros(12).await;
        for (f, frase) in lista(&c.retrato["frases"]).iter().enumerate() {
            for (p, pedaco) in lista(&frase["pedacos"]).iter().enumerate() {
                assert_eq!(pedaco["tem"] == false, faltam.contains(&(f as u8, p as u8)));
            }
        }
    }
    for _ in 0..4 {
        mesa[0].manda(json!({"t": "seguir"})).await;
    }
    todos_na(&mut mesa, "palpite").await;
    // Lista curta vale: o resto fica em branco.
    mesa[1].manda(json!({"t": "palpites", "textos": ["o a um meu minha"]})).await;
    mesa[0].ate(|r| r["jogadores"][1]["pronto"] == true).await;
    mesa[0].manda(json!({"t": "seguir"})).await;
    todos_na(&mut mesa, "revela").await;
    for frase in lista(&mesa[0].retrato["frases"]) {
        assert_eq!(frase["palpites"][3]["pts"], 0);
        assert_eq!(lista(&frase["palpites"][3]["palavras"]).len(), 0);
    }
    assert!(num(&mesa[0].retrato["frases"][0]["palpites"][1]["pts"]) > 0);
}

#[tokio::test]
async fn quem_sai_nao_segura_e_quem_cai_segura() {
    let s = sobe(Ajustes::default()).await;
    let (mut mesa, codigo) = s.partida(4).await;
    for c in &mut mesa[..2] {
        c.grava_tudo().await;
    }
    // O 2 cai: a fase espera por ele.
    drop(mesa.remove(2));
    mesa[0].ate(|r| r["jogadores"][2]["on"] == false && r["jogadores"][1]["pronto"] == true).await;
    assert_eq!(mesa[0].retrato["jogadores"][2]["pronto"], false);
    // O 3 sai: some da espera, mas continua na lista.
    mesa[2].manda(json!({"t": "sair"})).await;
    assert_eq!(mesa[2].fim().await, None);
    mesa[0].ate(|r| r["jogadores"][3]["on"] == false).await;
    assert_eq!(mesa[0].retrato["jogadores"][3]["pronto"], true);
    assert_eq!(mesa[0].retrato["fase"], "gravar");
    // De vez: o mesmo aparelho não volta para esta partida.
    assert_eq!(s.pede_entrada(&codigo, 3).await.fim().await.as_deref(), Some("em_jogo"));
    // O 2 volta, termina, e a fase anda sem o 3.
    let mut volta = s.entra(&codigo, 2).await;
    volta.grava_tudo().await;
    mesa[0].ate(|r| r["fase"] == "noar").await;
    volta.ate_quadros(12).await;
}

#[tokio::test]
async fn sair_sendo_o_ultimo_que_falta_faz_a_fase_andar() {
    let s = sobe(Ajustes::default()).await;
    let (mut mesa, _) = s.partida(3).await;
    for c in &mut mesa[..2] {
        c.grava_tudo().await;
    }
    mesa[2].manda(json!({"t": "sair"})).await;
    mesa[0].ate(|r| r["fase"] == "noar").await;
}

#[tokio::test]
async fn pedaco_errado_e_ignorado_e_regravar_substitui() {
    let s = sobe(Ajustes::default()).await;
    let (mut mesa, _) = s.partida(3).await;
    let (f, p) = mesa[1].meus()[0];
    let alheio = mesa[2].meus()[0];
    let mut sem_amostra = pedaco(f, p);
    sem_amostra.truncate(3);
    let mut impar = pedaco(f, p);
    impar.pop();
    let mut comprido = pedaco(f, p);
    comprido.resize(3 + 96_002, 0);
    let mut outro_tipo = pedaco(f, p);
    outro_tipo[0] = 2;
    for ruim in [vec![], vec![1], sem_amostra, impar, comprido, outro_tipo, pedaco(alheio.0, alheio.1), pedaco(9, 9)] {
        mesa[1].binario(ruim).await;
    }
    assert!(mesa[1].calado(std::time::Duration::from_millis(200)).await);

    // O maior que cabe, e depois um menor por cima.
    let mut cheio = vec![1, f, p];
    cheio.resize(3 + 96_000, 7);
    mesa[1].binario(cheio).await;
    mesa[1].ate(|r| r["meus"][0]["ok"] == true).await;
    let mut novo = vec![1, f, p];
    novo.resize(3 + 50, 9);
    mesa[1].binario(novo.clone()).await;
    mesa[1].ate(|_| true).await;
    mesa[0].manda(json!({"t": "seguir"})).await;
    mesa[2].ate_quadros(1).await;
    assert_eq!(mesa[2].quadros, [novo]);
}

#[tokio::test]
async fn partida_nova_na_final() {
    let s = sobe(Ajustes::default()).await;
    let (mut mesa, codigo) = s.partida(4).await;
    ate_o_voto(&mut mesa).await;
    mesa[0].manda(json!({"t": "seguir"})).await;
    todos_na(&mut mesa, "final").await;
    // Sem voto nenhum, vale a regra do empate.
    assert_eq!(mesa[0].retrato["melhor"], 0);

    // O 1 cai, o 2 sai (continua no placar) e chega gente nova.
    mesa[2].manda(json!({"t": "sair"})).await;
    mesa[2].fim().await;
    drop(mesa.drain(1..3));
    let novo = s.entra(&codigo, 9).await;
    assert_eq!((num(&novo.retrato["eu"]), &novo.retrato["fase"]), (4, &json!("final")));
    assert_eq!(novo.retrato["jogadores"][4]["joga"], false);
    assert_eq!(lista(&novo.retrato["pontos"]).len(), 4);
    mesa.push(novo);
    mesa[0].ate(|r| r["jogadores"][1]["on"] == false && lista(&r["jogadores"]).len() == 5).await;
    mesa[0].manda(json!({"t": "comecar"})).await;
    todos_na(&mut mesa, "gravar").await;
    let r = &mesa[2].retrato;
    assert_eq!(lista(&r["jogadores"]).iter().map(|j| num(&j["k"])).collect::<Vec<_>>(), [0, 3, 4]);
    assert!(lista(&r["jogadores"]).iter().all(|j| j["joga"] == true));
    assert_eq!((num(&r["rodada"]), lista(&r["meus"]).len()), (0, 4));
}

#[tokio::test]
async fn na_final_cheia_o_lugar_de_quem_saiu_serve() {
    let s = sobe(Ajustes::default()).await;
    let (mut mesa, codigo) = s.partida(8).await;
    ate_o_voto(&mut mesa).await;
    mesa[0].manda(json!({"t": "seguir"})).await;
    todos_na(&mut mesa, "final").await;
    assert_eq!(s.pede_entrada(&codigo, 9).await.fim().await.as_deref(), Some("sala_cheia"));
    mesa[5].manda(json!({"t": "sair"})).await;
    mesa[5].fim().await;
    let novo = s.entra(&codigo, 9).await;
    assert_eq!(novo.retrato["eu"], 5);
    assert_eq!(novo.retrato["jogadores"][5]["nome"], "J9");
    // A linha do placar era de quem saiu.
    assert!(lista(&novo.retrato["pontos"]).iter().all(|l| l["k"] != 5));
}
