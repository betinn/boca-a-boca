# Servidor de salas

Um binário em Rust que guarda as salas em memória e fala com os celulares por WebSocket. O contrato está em [PROTOCOLO.md](PROTOCOLO.md).

## Rodar

```
cd servidor
cargo run
```

Escuta em `ws://127.0.0.1:5120/ws`. `GET /saude` responde `ok` e `GET /versao` a versão. `boca-a-boca versao` imprime a versão e sai.

| Variável | Padrão | Para quê |
| --- | --- | --- |
| `BB_ESCUTA` | `127.0.0.1:5120` | endereço e porta |
| `BB_ORIGENS` | vazio (aceita todas) | sites que podem conectar, separados por vírgula (cabeçalho `Origin`) |
| `BB_VERSAO` | `local` | só na compilação: a versão embutida |

## Testar

```
cargo test
```

- `tests/regras.rs`: distribuição, cortes e pontuação, com os vetores de `../dados/vetores-regras.json`.
- `tests/partida.rs`: partidas inteiras por WebSocket, volta no meio das fases, `seguir`, partida nova.
- `tests/sala.rs`: entrada, dono, quedas, prazos e tetos.

Cada teste sobe o seu servidor numa porta livre. Os prazos vêm de `src/ajustes.rs`, e os testes encurtam o que precisam.

## Tetos

16 salas, 8 jogadores por sala, 200 conexões no total e 16 por IP, 20 mensagens por segundo por conexão (rajada de 60), 4 KB por JSON, 96 KB por quadro, 20 tentativas de sala inexistente por IP a cada 10 min. Sala vazia some em 2 min (10 min com partida em curso) e toda sala some com 3 h.

Memória: menos de 5 MB parado, uns 10 MB com 4 salas de 5 pessoas. O pior caso (16 salas de 8, todos os pedaços com 3 s) passa um pouco de 100 MB.

## O que nunca é gravado

Nada vai para disco. O log só tem a subida, a parada e, de hora em hora, contagens (salas criadas, conexões, salas abertas). Áudio, nome, palpite, código de sala e IP não aparecem nele. O áudio fica na memória só durante a rodada.

## Publicar

`deploy/constroi.sh` testa e gera o binário estático no GitHub Actions. `deploy/boca-a-boca.service` é a unidade do systemd e `deploy/Caddyfile` um exemplo do bloco do site.
