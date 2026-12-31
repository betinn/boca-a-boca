# Contrato, parte 2: salas de verdade (cada um no seu celular)

Complementa `CONTRATO.md`. O jogo passa a ter dois modos:

- **sala** (principal): cada pessoa no próprio celular, ligada ao servidor de salas (`servidor/PROTOCOLO.md`). Todos gravam ao mesmo tempo, todos palpitam ao mesmo tempo, a fita toca junto em todos.
- **um celular só** (secundário): o modo que já existia, passando de mão em mão. A Demonstração roda nele.

A pele não fala com a rede. O núcleo traduz o retrato da sala nos mesmos dados `d` de sempre, com os acréscimos abaixo. Valem todas as regras do `CONTRATO.md` (ganchos, visão, `quadro`, regras de tela).

## Quem manda

No modo sala, só o dono da sala avança as telas comuns. Toda tela recebe:

- `d.sala`: `true` no modo sala, ausente no modo de um celular só.
- `d.manda`: `true` se este aparelho avança a tela (no modo de um celular só é sempre `true`).
- `d.quemManda`: nome do dono, para mostrar "esperando Bia" quando `d.manda` é `false`.

Quando `d.manda` é `false`, a pele **não desenha** os botões de avançar da tela (listados em cada tela abaixo) e mostra no lugar uma linha curta com `d.quemManda`.

## Telas novas

### inicio (a primeira tela)
`d = { codigo|null, nome, tema, modo, temas: [{id, nome}], aviso|null }`
- `codigo`: veio no endereço (`/PATO-482`) → a pessoa foi convidada: a tela pede só o nome e mostra o código.
- `nome`: último nome usado neste aparelho (pode vir vazio).
- `aviso`: texto curto de erro ou de fim ("Sala cheia", "Essa sala não existe", "Partida em andamento", "Áudios apagados.").
Ganchos: `form[data-form=sala]` com `input[name=nome]` (maxlength 9), `input[name=codigo]` (maxlength 9; escondido até a pessoa pedir, salvo se `d.codigo` veio) e botão de enviar · `[data-acao=com-codigo]` (mostra o campo do código; some se `d.codigo` veio) · `[data-acao=local]` ("Um celular só") · `[data-acao=demo]` ("Demonstração") · `[data-tema-id]` e `[data-modo-id]` (o seletor de tema mora aqui).
O núcleo decide pelo campo do código: vazio cria sala, preenchido entra. O texto do botão de enviar é da pele: "Criar sala" sem código, "Entrar" com código.
Visão: `codigo(mostrar)` (mostra o campo do código e troca o texto do botão) · `ocupado(sim)` (ligando ao servidor: botão desligado) · `erro(texto)` (mostra o aviso sem remontar a tela).
Hierarquia: criar ou entrar em sala é o principal; "Um celular só" e "Demonstração" são secundários, pequenos.

### aguarde (terminei a minha parte, faltam os outros)
`d = { motivo: 'gravar'|'palpite'|'voto', jogadores: [{ nome, k, on, pronto }], eu, manda, quemManda }`
Gancho: `[data-acao=seguir]` (só com `d.manda`; texto "Seguir sem esperar").
Visão: `atualiza(jogadores)` (chamado a cada retrato: quem ficou pronto, quem caiu).
Mostra os personagens de todos, com quem já terminou e quem ainda falta bem distintos; `on:false` = caiu.

## Telas que mudam no modo sala

### sala
`d = { sala: true, codigo, link, eu, manda, quemManda, min, max, lugares: [{ nome, k, on }|null × max] }`
Ganchos no modo sala: `[data-acao=copiar]` (o núcleo usa o compartilhar do sistema quando existe, senão copia o link) · `[data-acao=comecar]` (só com `d.manda`) · `[data-tira="<k>"]` (só com `d.manda`, e nunca no próprio lugar) · `[data-acao=sair]`.
Sem formulário de entrar e sem Demonstração: o nome já foi dado no `inicio`. O próprio lugar (`d.eu`) aparece marcado ("você").
Visão: `senta`, `sai`, `conta`, `copiado` como antes, e `liga(k, on)` (caiu ou voltou).
No modo de um celular só a sala ganha `[data-acao=voltar]` (volta ao `inicio`) e perde a Demonstração e o seletor de tema, que foram para o `inicio`.

### gravar, palpite, voto
Iguais. Depois do último pedaço, do último palpite ou do voto, o núcleo mostra `aguarde`.

### fita
Com `d.manda` falso, não desenha `[data-acao=denovo]` nem `[data-acao=proxima]`. `[data-acao=baixar]` continua para todos na revelada.
No modo sala o "de novo" do dono toca de novo em todos.

### placar
Com `d.manda` falso, não desenha `[data-acao=seguir]`.

### final
No modo sala: `[data-acao=apagar]` passa a ser "Sair" (apaga os áudios do aparelho e deixa a sala) e, com `d.manda`, aparece `[data-acao=denovo]` ("Jogar de novo"). `d.fitas[].tem` diz se este aparelho tem o áudio daquela fita (quem voltou no meio pode não ter as antigas): sem `tem`, os botões de ouvir e baixar daquela linha ficam desligados.

### passe, junto
Só existem no modo de um celular só.

## Queda de conexão

O núcleo mostra uma barra própria ("reconectando", em `nucleo/base.css`, como a da demonstração) por cima da tela atual. A pele não faz nada.

## Mudanças

### 2026-12-30: esclarecimentos do núcleo (nenhum gancho nem formato anterior mudou)

- **Ordem ao montar**, como no `CONTRATO.md`. Início: `codigo(true)` se a pessoa já tinha aberto o campo antes de trocar tema ou modo. Sala: `senta(k, jogador, false)` de cada um (seguido de `liga(k, false)` se caiu) e `conta(n)`. Aguarde: nada; `atualiza` vem no retrato seguinte.
- **inicio**: o núcleo desliga o botão de enviar junto com `ocupado(true)`. `erro(texto)` também serve para "Escreva seu nome". Convite (`d.codigo`) para uma sala que não existe mais monta o `inicio` de novo sem código, com o aviso. Avisos além dos listados: "Sem ligação com o servidor", "A sala acabou", "Esse nome não vale", "Tentativas demais, espere um pouco", "Algo deu errado, entre de novo", "Sem ligação" (as frases do modo de um celular só não chegaram).
- **sala**: `d.link` é o endereço de onde a página veio (`<host>/<CODIGO>`). `comecar` fica desligado com menos de `min` ligados, mesmo com mais gente sentada. `copiado(true)` só vem quando o link foi para a área de transferência, não no compartilhar do sistema.
- **aguarde**: `jogadores` traz só quem joga esta partida; quem terminou aparece `pronto` na hora, sem esperar o servidor. `on:false` com `pronto:true` é quem saiu ou caiu depois de terminar: não falta.
- **voto**: `d.fitas[].tem` vem também aqui. No voto e no final o núcleo desliga `[data-toca]` e `[data-baixa]` das fitas sem áudio. No modo de um celular só `tem` é sempre `true`.
- **final**: o núcleo desliga `[data-acao=denovo]` com menos de `min` ligados.
- **Troca de dono**: as telas com `d.manda` são montadas de novo com os dados novos. Na fita o som não para: depois de montar vêm direto `fase(<fase atual>)` e, se alguém está falando, `pedaco(i)`, sem passar por `entrada`.
- **fita**: só é montada com o áudio já emendado (antes disso aparece `espera`). Quem recarrega a página ouve a fita da vez do começo.
- **semmic** no modo sala: "Voltar" sai da sala.
- **espera** aparece também no modo sala: "voltando para a sala...", "abrindo o microfone...", "chegando as vozes...".
- **Barra de reconectando** (`#rede`): 3,6em no alto, por cima da tela, com `[data-acao=sair]` próprio, fora do `#palco`.
- **Reserva**: se a pele não tiver `inicio` ou `aguarde`, entra a tela de `nucleo/reserva.js`.

### 2026-12-30: convite sem saída, "sem código" e link

- **inicio, convite que não serve mais** (sala cheia, inexistente, em andamento, ou a pessoa foi tirada): volta com `d.codigo = null` e o `d.aviso`, e o endereço vira `/`, para a pessoa poder criar outra sala. Substitui o que está dito acima só para a inexistente.
- **inicio, gancho novo e opcional `[data-acao=sem-codigo]`** (desiste do código): o núcleo limpa o campo e chama `codigo(false)`. A escolha sobrevive à troca de tema e modo. Não vale quando `d.codigo` veio.
- **sala de um celular só**: `d.link` e `d.codigo` vêm `null`. A pele não desenha o endereço nem `[data-acao=copiar]`.

## Para os testes

- `?servidor=ws://127.0.0.1:<porta>/ws` aponta para outro servidor de salas. Só vale para `localhost`, `127.0.0.1` e `[::1]`.
- `Jogo.rede.retrato`: o último retrato (`null` fora de sala). `Jogo.rede.ligado`. `Jogo.rede.fitas`: `[{ rodada, frase, dur, amostras }]`, as fitas emendadas neste aparelho; a emenda é sempre a 16 kHz, então `dur` e `amostras` são idênticas em todos.
- `Jogo.rede.cair()`: derruba a ligação como uma queda de rede; a volta é automática.
- `Jogo.E`, `pular`, `encerrar` e `iniciar` são só do modo de um celular só. A página abre em `inicio` (`Jogo.E.fase` igual a `'inicio'`); em sala `Jogo.E.fase` é `'rede'`. A demonstração, ao sair ou apagar, volta ao `inicio`; o modo de um celular só volta à sua sala.
- No aparelho: `bb-id` (segredo da volta), `bb-nome`, `bb-sala` (sala em que está; recarregar o endereço dela volta direto), `bb-tema`, `bb-modo`.
