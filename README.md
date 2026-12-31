# Boca a Boca

Telefone sem fio falado, para 3 a 8 pessoas. Cada um grava pedaços soltos de uma frase, sem saber o resto e num tom sorteado. O jogo emenda as vozes, toca a fita e todo mundo tenta adivinhar a frase.

Dois modos: em sala, cada pessoa no seu celular, entrando por um link; ou um celular só, passando de mão em mão.

O jogo é HTML, CSS e JavaScript puros, sem etapa de montagem. As salas ficam num servidor pequeno em Rust, que guarda tudo só na memória: áudio, nome e palpite nunca vão para disco.

## Rodar

```
cargo build --release --manifest-path servidor/Cargo.toml
npm run servir
```

Abre em `http://localhost:8761/`. Para outra porta: `npm run servir -- 9000`. O comando sobe junto o servidor de salas. Sem ele compilado, a página abre do mesmo jeito e só o modo de um celular só funciona.

O navegador só libera o microfone em `localhost` ou em https. Para jogar com vários celulares na rede local, crie um certificado próprio e guarde em `certificado/cert.pem` e `certificado/chave.pem` (a pasta fica fora do git). O jogo passa a atender também em https na porta seguinte e mostra o endereço ao iniciar.

## Testar

Precisa do Node 18.2 ou mais novo, do Google Chrome e do servidor de salas compilado (ou o caminho dele em `BB_SERVIDOR`).

```
npm install
npm run teste
npm run teste:regras
npm run teste:partida -- bocao escuro 4
npm run teste:sala -- radio claro 3
npm run teste:queda
npm run teste:publicado -- https://endereco/
npm run capturas
```

- `teste` roda tudo, menos o `publicado`.
- `teste:partida` joga no modo de um celular só; `teste:sala`, em rede, com um navegador por jogador. Os dois aceitam tema, modo e número de jogadores, ou as variáveis `BB_TEMA`, `BB_MODO` e `BB_JOGADORES`.
- `teste:queda` cobre página recarregada, aba fechada, troca de dono, sala cheia e afins.
- `teste:publicado` joga partidas de 3 e de 4 contra um endereço no ar.
- `capturas` fotografa as telas de cada tema e modo em `testes/saida/`.
- `BB_HEADLESS=0` mostra o navegador. `BB_PARALELO=1` roda um teste por vez.
- `cargo test --manifest-path servidor/Cargo.toml` testa o servidor de salas.

## Pastas

- `index.html`: a página do jogo.
- `nucleo/`: fluxo da partida, salas, regras, áudio e voz de mentira.
- `temas/`: a aparência. Cada tema tem `pele.js` e `pele.css`.
- `dados/`: banco de frases e casos de teste, usados pelo jogo e pelo servidor.
- `servidor/`: servidor de salas. Veja [servidor/LEIA.md](servidor/LEIA.md) e o [protocolo](servidor/PROTOCOLO.md).
- `fontes/`: fontes servidas junto com o jogo.
- `testes/`: testes e capturas.
- `ferramentas/`: servidor local.

## Criar um tema

Siga [temas/CONTRATO.md](temas/CONTRATO.md) e [temas/CONTRATO-SALAS.md](temas/CONTRATO-SALAS.md): eles listam as telas, os dados que cada uma recebe e os atributos que os botões precisam ter.

## Fontes

Todas sob a SIL Open Font License, no recorte latin distribuído pelo @fontsource.

## Publicação

Publicado por GitHub Actions.
