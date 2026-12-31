# Protocolo das salas (WebSocket)

Um binário em Rust guarda as salas em memória e fala com cada celular por um WebSocket em `/ws`.
O servidor sorteia frases, tons e distribuição, guarda os pedaços de áudio da rodada (só em memória), calcula os pontos e conta os votos.
O celular grava, corta o silêncio, manda o pedaço, recebe os pedaços dos outros, emenda e toca.
Nada vai para disco nem para log: nem áudio, nem nome, nem palpite, nem código de sala.

## 1. Conexão e identidade

- Endereço: `wss://<site>/ws`. Local: `ws://127.0.0.1:5120/ws`.
- Cada aparelho gera uma vez um `id` (32 hex aleatórios, `crypto.getRandomValues`) e guarda em `localStorage`. É o segredo que deixa voltar para o mesmo lugar na sala. O servidor nunca repassa `id` a ninguém.
- Texto = JSON com o campo `t`. Binário = pedaço de áudio (seção 4).
- A primeira mensagem tem de ser `criar` ou `entrar`, em até 10 s.
- O servidor manda `Ping` do WebSocket a cada 20 s e derruba quem fica 45 s sem responder.

## 2. Do celular para o servidor

| Mensagem | Quem / quando | O que faz |
| --- | --- | --- |
| `{t:"criar", id, nome}` | primeira mensagem | cria a sala e entra como dono |
| `{t:"entrar", sala, id, nome}` | primeira mensagem | entra; se o `id` já está na sala, é uma volta (o `nome` é ignorado) |
| `{t:"tirar", k}` | dono, fase `sala` | tira o jogador do lugar `k` |
| `{t:"comecar"}` | dono, fase `sala` ou `final`, 3 a 8 jogadores ligados | começa uma partida (na `sala`: com todos os lugares ocupados; na `final`: partida nova só com quem está ligado) |
| *(binário)* | fase `gravar`, dono do pedaço | guarda o pedaço; mandar de novo substitui |
| `{t:"pronto"}` | fase `gravar`, com todos os seus pedaços enviados | marca o jogador como pronto |
| `{t:"palpites", textos:[...]}` | fase `palpite` | os palpites do jogador, um por frase (texto vazio = não escreveu); marca como pronto |
| `{t:"voto", i}` | fase `voto` | voto na fita `i` (seção 3, `fitas`); marca como pronto |
| `{t:"tocar"}` | dono, fases `noar` e `revela` | toca de novo a fita atual em todos (`toque` sobe 1) |
| `{t:"seguir", fase, cursor}` | dono, qualquer fase de jogo | passa adiante sem esperar (tabela da seção 5). `fase` e `cursor` são os do retrato na tela (opcionais): se a sala já saiu de lá, o pedido é ignorado |
| `{t:"sair"}` | qualquer um | sai da sala de vez |

Mensagem bem escrita que chega fora de hora, de quem não pode ou com número fora da faixa é ignorada, sem erro e sem retrato novo. JSON torto, `t` desconhecido, JSON acima do limite ou um segundo `criar`/`entrar` recebe `erro` `protocolo` e a conexão é fechada. `palpites` e `voto` podem ser mandados de novo enquanto a fase durar: vale o último. Palpite comprido é cortado; lista curta deixa o resto em branco.

Limites: `nome` de 1 a 9 caracteres depois de aparar espaços (sem caracteres de controle); palpite até 90 caracteres; JSON até 4 KB; binário até 96 KB (98 304 bytes, acima disso a conexão é fechada); no máximo 20 mensagens por segundo por conexão (rajada de 60), acima disso a conexão é fechada.

## 3. Do servidor para o celular

`{t:"erro", cod}` com `cod` em: `sala_inexistente`, `sala_cheia`, `em_jogo` (partida em curso e o `id` não é da sala), `lotado` (teto de salas), `nome`, `protocolo`, `muitas_tentativas` (errou o código da sala vezes demais, seção 7), `tirado` (o dono tirou você), `outra_conexao` (o mesmo `id` abriu outra conexão, que ficou valendo).
Depois de qualquer `erro` o servidor fecha a conexão, e o celular não deve reconectar sozinho. Conexão que fecha **sem** `erro` (queda, servidor reiniciado, excesso de mensagens) pode reconectar com `entrar` e o mesmo `id`. Sala que expira com gente ligada manda `sala_inexistente`.

`{t:"sala", ...}` é o retrato inteiro da sala, do ponto de vista de quem recebe. O servidor manda um retrato novo a cada mudança, para todos (pedaço de áudio aceito: só para quem mandou, porque só o `ok` dele muda). O celular não guarda estado próprio da partida: desenha o último retrato.

```jsonc
{
  "t": "sala",
  "codigo": "PATO-482",
  "eu": 2,                 // meu lugar (0 a 7): cor e personagem saem daqui
  "dono": 0,               // lugar de quem manda (seção 6)
  "fase": "sala",          // sala | gravar | noar | palpite | revela | placar | voto | final
  "jogadores": [           // só os lugares ocupados, em ordem de lugar; quem mandou "sair" fica com on:false e pronto:true
    { "k": 0, "nome": "Bia", "on": true, "pronto": false, "joga": true }
  ],                       // joga=false: entrou na sala durante a "final" e espera a próxima partida
  "rodada": 0, "rodadas": 3,

  // fase gravar: só os MEUS pedaços
  "meus": [ { "frase": 1, "pedaco": 2, "txt": "caré ven", "tom": "bravo", "ok": false } ],

  // fases noar, palpite, revela (a rodada atual)
  "frases": [ {
    "pedacos": [ { "dono": 0, "tom": "bravo", "tem": true, "txt": null } ],   // txt só na revela
    "fora": 3,             // lugar de quem ficou de fora (null com 3 jogadores)
    "texto": null,         // só na revela
    "palpites": null       // só na revela: [{ k, palavras:[{txt, ok}], pts, mult }], um por jogador da partida
  } ],
  "cursor": 0,             // fases noar e revela: a fita da vez
  "toque": 0,              // sobe 1 a cada vez que a fita da vez deve tocar em todos

  // placar, voto e final
  "pontos": [ { "k": 0, "pontos": 12, "ganho": 5 } ],   // em ordem de pontos; ganho = da última rodada
  "fitas": [ { "i": 0, "rodada": 0, "frase": 0, "texto": "o jacaré vendeu pastel na lua" } ],  // voto e final: todas as frases da partida, i = rodada * n + frase
  "votos": null,           // só na final: quantos votos cada fita teve
  "melhor": null           // só na final: i da mais votada (empate ou nenhum voto: a de menor i)
}
```

Campos que não valem para a fase vêm `null` ou ausentes. O texto das frases nunca sai do servidor antes da `revela` (nas fases `gravar`, `noar` e `palpite` cada um só conhece o texto dos próprios pedaços).

## 4. Áudio

- Formato único: PCM 16 bits, mono, 16 000 Hz, little-endian, sem cabeçalho. O celular corta o silêncio e converte antes de mandar. Cada pedaço tem no máximo 3 s (96 000 bytes).
- Quadro binário, nos dois sentidos: byte 0 = `1`, byte 1 = frase, byte 2 = pedaço, depois as amostras.
- O servidor confere fase, dono do pedaço e tamanho (par, 2 a 96 000 bytes de amostras). Quadro inválido é ignorado e conta para o limite de mensagens. Regravar vale até a fase acabar, mesmo depois do `pronto`.
- Ao entrar na fase `noar` o servidor manda a todos os quadros de todos os pedaços da rodada (os que faltam ficam com `tem:false` e viram silêncio na emenda: 0,4 s). Os quadros vêm logo **depois** do retrato que abre a fase, na ordem das fitas: o celular espera chegarem os pedaços com `tem:true` da fita antes de tocar. Quem volta nas fases `noar`, `palpite` ou `revela` recebe os quadros de novo depois do retrato.
- O servidor só guarda o áudio da rodada atual. Ele é apagado quando a rodada seguinte começa, quando a partida chega à `final`, quando todos mandam `sair` ou a sala expira (queda de todos ao mesmo tempo não apaga: numa casa, o Wi-Fi pisca para todo mundo). As fitas das rodadas anteriores (para o voto e para baixar) ficam emendadas no celular; quem voltou no meio pode não ter as antigas.

## 5. Fases

| Fase | Anda sozinha quando | `seguir` do dono |
| --- | --- | --- |
| `sala` | nunca | (não vale; usa `comecar`) |
| `gravar` | todos os jogadores da partida estão prontos | vai para `noar`; pedaço que falta vira silêncio |
| `noar` | nunca | próxima fita (`cursor`+1, `toque`+1); depois da última, `palpite` |
| `palpite` | todos prontos | vai para `revela`; palpite que falta vale zero |
| `revela` | nunca | próxima fita; depois da última, `placar` |
| `placar` | nunca | próxima rodada (`gravar`) ou, depois da última, `voto` |
| `voto` | todos prontos | vai para `final`; quem não votou não conta |
| `final` | nunca | (não vale; `comecar` abre partida nova, `sair` deixa a sala) |

"Todos" são os jogadores da partida, ligados ou não: quem caiu segura a fase até voltar ou até o dono mandar `seguir`.
Ao entrar em `noar` e em `revela`, `cursor` = 0 e `toque` sobe 1. `pronto` de cada jogador zera a cada fase. `toque` nunca volta a zero enquanto a sala existe, nem em partida nova.
O servidor pontua ao entrar na `revela` (um ponto por palavra certa, sem ligar para acento, maiúscula ou ordem; quem estava de fora da frase vale em dobro) e soma no total ao entrar no `placar`.
Partida: 3 rodadas. Em cada rodada, n frases para n jogadores, com a mesma distribuição de `nucleo/regras.js` (4 pedaços até 5 jogadores, n−1 acima; ninguém com dois pedaços vizinhos; de 4 para cima cada frase deixa um de fora e cada jogador fica de fora de exatamente uma). Tons sorteados sem repetir dentro da frase.

## 6. Sala, dono e quedas

- Código: um bicho de 4 ou 5 letras (lista fixa, sem acento) + hífen + 3 dígitos, ex. `PATO-482`. O servidor aceita minúsculas e sem hífen.
- Lugar `k`: o menor livre na hora de entrar. Na `final` a lista ainda guarda quem foi embora, por causa do placar; com os 8 lugares ocupados, quem chega fica com o de alguém que saiu ou caiu há mais de 60 s, e a linha dele some de `pontos`. Na fase `sala`, quem cai por mais de 60 s ou manda `sair` libera o lugar. Com a partida em curso o lugar fica guardado até a `final` (ou até `sair`).
- Entrar com `id` novo: só nas fases `sala` e `final` (`joga:false` na `final`), até 8 lugares. Fora disso, `em_jogo`.
- Mesmo `id` numa segunda conexão: a nova vale, a antiga é fechada.
- Dono: quem criou. Se o dono fica 15 s desligado (ou sai), o cargo passa ao jogador ligado de menor `k`, e não volta sozinho.
- `sair` no meio da partida: o jogador continua na conta (pedaços viram silêncio, palpites valem zero), marcado `on:false`, e não segura mais as fases. O que ele já tinha mandado na rodada continua valendo. O mesmo `id` só entra de novo na `final`. Se todos mandarem `sair` no meio da partida, a sala acaba na hora.
- Sala sem ninguém ligado some depois de 2 min (fase `sala` ou `final`) ou 10 min (partida em curso). Sala some com 3 h de vida, sempre.

## 7. Tetos do processo

16 salas ao mesmo tempo, 8 jogadores por sala, 200 conexões no total e 16 por IP (o IP vem do `X-Forwarded-For` posto pelo Caddy; no IPv6 conta a rede /64), acima disso o servidor recusa o WebSocket com HTTP 429. 20 tentativas de `entrar` com sala inexistente por IP a cada 10 min; depois disso todo `entrar` desse IP recebe `muitas_tentativas` até a janela passar. No ar, o servidor só aceita conexão vinda do próprio site (cabeçalho `Origin`, HTTP 403). Pior caso de áudio em memória: 16 salas × 56 pedaços × 96 KB ≈ 86 MB; uso real esperado: poucos MB. O serviço roda com `MemoryMax=128M` no systemd.

## 8. HTTP

`GET /saude` responde `ok`; `GET /versao` responde a versão embutida na compilação (a mesma do arquivo `VERSAO` do pacote). Os dois só em `127.0.0.1`. `boca-a-boca versao` na linha de comando imprime a mesma versão e sai.

## Mudanças

Decisões tomadas ao escrever o servidor, onde o documento era omisso ou ambíguo. Nada que já estava descrito mudou de forma.

1. **`seguir` aceita `fase` e `cursor`** (opcionais). Sem eles, um toque do dono no instante em que a fase anda sozinha, ou um toque duplo, pularia uma fita. O cliente deve mandar os dois, copiados do retrato.
2. **Três códigos de erro novos**: `tirado`, `outra_conexao` e `muitas_tentativas`. Sem os dois primeiros, o celular tirado voltaria sozinho, e duas abas do mesmo aparelho ficariam se derrubando para sempre.
3. **Todo `erro` fecha a conexão**, não só na entrada. Regra simples para o cliente: com `erro`, volta ao início; sem `erro`, reconecta.
4. **Fora de hora é ignorado em silêncio**; mensagem torta é `protocolo`.
5. **`comecar` na `sala`** pede 3 ligados, mas leva também quem caiu há menos de 60 s e ainda tem o lugar (abrir outro aplicativo para mandar o link derruba a conexão). O dono pode usar `tirar` antes.
6. **Quem mandou `sair`** aparece com `on:false` e `pronto:true`: quem falta terminar é sempre quem tem `joga:true` e `pronto:false`.
7. **Lugar na `final` cheia**: ver a seção 6.
8. **"Sala esvazia"** quer dizer todos terem mandado `sair`, para uma queda geral de rede não apagar o áudio da rodada.
9. **Retrato antes dos quadros** ao entrar em `noar`; pedaço aceito gera retrato só para quem mandou.
10. **Sem nenhum voto**, `melhor` é 0 (a mesma regra do empate).
11. **Teto de 200 conexões no total** e conferência de `Origin`, para a memória caber no limite do serviço.
12. **`Referrer-Policy: no-referrer`** e endereço de sala fora do log no Caddy: o código vai no caminho do endereço (`/PATO-482`) e iria parar no log de acesso.
