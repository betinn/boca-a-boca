//! Distribuição, cortes e pontuação, com os mesmos vetores do teste em JavaScript.

use std::collections::HashSet;

use boca_a_boca::frases::{BANCO, cortar, sortear};
use boca_a_boca::regras::*;
use boca_a_boca::sorte::Sorte;
use serde::Deserialize;

/// Confere uma distribuição contra as regras; devolve a lista de problemas (vazia = tudo certo).
fn conferir(p: usize, frases: &[Divisao], n: usize) -> Vec<String> {
    let mut erros = Vec::new();
    let (mut conta, mut fora) = (vec![0; n], vec![0; n]);
    if frases.len() != n {
        erros.push("número de frases diferente do de jogadores".into());
    }
    for (f, frase) in frases.iter().enumerate() {
        if frase.donos.len() != p {
            erros.push(format!("frase {f}: {} pedaços, esperava {p}", frase.donos.len()));
        }
        if frase.donos.windows(2).any(|par| par[0] == par[1]) {
            erros.push(format!("frase {f}: pedaços vizinhos do mesmo jogador"));
        }
        for &d in &frase.donos {
            conta[d] += 1;
            if Some(d) == frase.fora {
                erros.push(format!("frase {f}: jogador de fora gravou"));
            }
        }
        let dentro: HashSet<_> = frase.donos.iter().collect();
        match frase.fora {
            Some(j) if n >= 4 => fora[j] += 1,
            None if n < 4 => {}
            _ => erros.push(format!("frase {f}: jogador de fora errado")),
        }
        if dentro.len() != if n >= 4 { n - 1 } else { n } {
            erros.push(format!("frase {f}: {} participantes", dentro.len()));
        }
    }
    if conta.iter().any(|&c| c != conta[0]) {
        erros.push(format!("quantidades diferentes: {conta:?}"));
    }
    if n >= 4 && fora.iter().any(|&x| x != 1) {
        erros.push(format!("de fora de mais ou menos de uma frase: {fora:?}"));
    }
    erros
}

#[test]
fn distribuicao_segue_as_regras() {
    for n in 3..=8 {
        for semente in 0..3000 {
            let frases = distribuir(n, &mut Sorte::com_semente(semente));
            let erros = conferir(pedacos_por(n), &frases, n);
            assert!(erros.is_empty(), "n={n} semente={semente}: {erros:?}");
        }
    }
}

#[test]
fn conferir_pega_erro_de_proposito() {
    let d = |donos: [usize; 4]| Divisao { fora: None, donos: donos.to_vec() };
    assert!(!conferir(4, &[d([0, 0, 1, 2]), d([0, 1, 2, 1]), d([2, 1, 0, 2])], 3).is_empty());
}

#[test]
fn banco_tem_os_cortes_certos() {
    for (banco, max) in [(&BANCO.curtas, 4), (&BANCO.longas, 6)] {
        let mut textos = HashSet::new();
        for marcada in banco {
            let mut cortes: Vec<_> = marcada.chars().filter_map(|c| c.to_digit(10)).collect();
            cortes.sort_unstable();
            assert_eq!(cortes, (1..=max).collect::<Vec<_>>(), "{marcada}");
            for p in max as usize..=max as usize + 1 {
                let c = cortar(marcada, p);
                assert_eq!(c.pedacos.len(), p, "{marcada}");
                assert!(c.pedacos.iter().all(|x| (1..=20).contains(&x.chars().count())), "{:?}", c.pedacos);
                assert_eq!(c.pedacos.concat().replace(' ', ""), c.texto.replace(' ', ""));
                let ruim = |x: &String| ["ç", "nh", "lh", "rr", "ss"].iter().any(|r| x.starts_with(r));
                assert!(!c.pedacos.iter().any(ruim), "pedaço ilegível: {:?}", c.pedacos);
                textos.insert(c.texto);
            }
        }
        assert_eq!(textos.len(), banco.len(), "frase repetida");
    }
}

#[test]
fn partida_nao_repete_frase() {
    for n in 3..=8 {
        for semente in 0..50 {
            let rodadas = sortear(n, RODADAS, &mut Sorte::com_semente(semente));
            assert_eq!(rodadas.len(), RODADAS);
            assert!(rodadas.iter().all(|r| r.len() == n));
            assert!(rodadas.iter().flatten().all(|c| c.pedacos.len() == pedacos_por(n)));
            assert_eq!(rodadas.iter().flatten().map(|c| &c.texto).collect::<HashSet<_>>().len(), RODADAS * n);
        }
    }
}

// ── Vetores gerados pelo código JavaScript ──────────────────────────

#[derive(Deserialize)]
struct Vetores {
    pontuacao: Vec<Ponto>,
    cortes: Vec<Corte>,
}

#[derive(Deserialize)]
struct Ponto {
    frase: String,
    palpite: String,
    certas: u32,
    total: usize,
    marcadas: Vec<bool>,
    palavras: Vec<String>,
}

#[derive(Deserialize)]
struct Corte {
    marcada: String,
    p: usize,
    texto: String,
    pedacos: Vec<String>,
}

fn vetores() -> Vetores {
    serde_json::from_str(include_str!("../../dados/vetores-regras.json")).unwrap()
}

#[test]
fn pontuacao_igual_a_do_javascript() {
    let vetores = vetores().pontuacao;
    assert!(vetores.len() >= 20);
    for v in vetores {
        let aqui = pontuar(&v.frase, &v.palpite);
        assert_eq!(aqui, Pontuacao { certas: v.certas, total: v.total, marcadas: v.marcadas }, "{:?}", v.palpite);
        assert_eq!(limpar(&v.palpite), v.palavras);
    }
}

#[test]
fn cortes_iguais_aos_do_javascript() {
    let vetores = vetores().cortes;
    assert!(vetores.len() >= 100);
    for v in vetores {
        let aqui = cortar(&v.marcada, v.p);
        assert_eq!((aqui.texto, aqui.pedacos), (v.texto, v.pedacos), "{} em {}", v.marcada, v.p);
    }
}

#[test]
fn palavra_partida_so_vale_inteira() {
    let marca = |palpite: &str| marcar(palpite, &pontuar("o jacaré vendeu pastel", palpite).marcadas);
    let sim = |t: &str| (t.to_owned(), true);
    let nao = |t: &str| (t.to_owned(), false);
    assert_eq!(marca("O  jacare, comeu!"), [sim("O"), sim("jacare,"), nao("comeu!")]);
    assert_eq!(marca("jacaré/vendeu pastel-frito ?"), [sim("jacaré/vendeu"), nao("pastel-frito"), nao("?")]);
}
