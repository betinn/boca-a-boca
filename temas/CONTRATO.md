# Contrato entre o jogo e a pele de cada tema

O **núcleo** (`nucleo/jogo.js`) cuida do fluxo, do estado, do áudio, dos relógios e dos cliques.
A **pele** (`temas/<id>/pele.js` + `pele.css`) cuida de tudo o que se vê: HTML, personagens, tipografia, animação e os textos de enfeite.
O núcleo nunca escreve classe ou HTML de tema. A pele nunca muda o estado da partida nem toca áudio.

## 1. Tema e modo

- `<body data-tema="radio|bocao" data-modo="claro|escuro">`. Todo o CSS da pele fica debaixo de `body[data-tema=<id>]`; as cores do modo em `body[data-tema=<id>][data-modo=claro|escuro]`.
- Guardado em `localStorage`: `bb-tema` e `bb-modo`. Sem `bb-tema`: `radio`. Sem `bb-modo`: segue `prefers-color-scheme` (e acompanha a mudança do sistema).
- `?tema=` e `?modo=` na URL valem só para aquela visita (não gravam). Servem para teste e captura.
- As duas peles são carregadas de uma vez (são pequenas). A troca só acontece na sala: o núcleo muda o `body` e monta a sala de novo.
- Cada `pele.css` declara os seus próprios `@font-face`, apontando para `../../fontes/`.

## 2. Palco

`index.html` tem `.tela > .quadro > (#demo + main#palco)`. Em `.quadro`, `1em = 10px` num celular de 384px de largura, encolhendo se a tela for baixa (`nucleo/base.css`). A pele trabalha em `em`.
Para cada tela o núcleo cria `<div class="jg jg-<tela>">` vazio dentro de `#palco` (que recebe `data-tela="<tela>"`), ocupando o palco inteiro, e chama a pele.
`nucleo/base.css` só tem reset, palco, barra de demonstração. A pele define estas variáveis no `body[data-tema][data-modo]`, usadas pelo núcleo: `--bb-fundo` (fundo da página), `--bb-tinta` (texto), `--bb-destaque`.

## 3. Registro

```js
window.Peles = window.Peles || {};
Peles.bocao = {
  nome: 'Bocão',
  fundo: { claro: '#......', escuro: '#......' },  // vira o <meta name=theme-color>
  telas: { sala, semmic, passe, junto, gravar, fita, palpite, placar, voto, final, espera },
};
```

Cada `telas.<tela>(r, d)` recebe a raiz `r` (vazia, já no DOM) e os dados `d`, preenche `r` e devolve um objeto **visão** com os métodos da tela (todos opcionais para o núcleo: ele confere se existem antes de chamar). Em toda tela valem:

- `quadro(dt, t, s)`: a cada quadro de animação. `dt` em segundos, `t` relógio em segundos, `s` o estado vivo da tela (abaixo).
- `sair()`: ao trocar de tela.

**Jogador** é sempre `{ nome, k }`, com `k` de 0 a 7 (o lugar na sala). Cor e personagem saem de `k`, por conta da pele (8 cores e 8 personagens distintos por tema; a cor precisa funcionar no claro e no escuro).

## 4. Ganchos

O núcleo liga os eventos por delegação na raiz. A pele só precisa pôr os atributos nos elementos certos (`button` de verdade, com `type="button"`, salvo o de enviar formulário). O núcleo liga e desliga `disabled` e `aria-pressed`; a pele estiliza esses estados. Os testes usam só estes ganchos, `#palco[data-tela]` e `window.Jogo`.

O núcleo também escreve `r.dataset.estado` / `r.dataset.fase` onde indicado, para o CSS reagir sem JS.

## 5. Telas

### sala
`d = { codigo, link, min, max, lugares: [jogador|null × max], aviso|null, tema, modo, temas: [{id, nome}] }`
`link` é o texto do endereço da sala (enfeite por enquanto; copiar funciona).
Ganchos: `form[data-form=entrar]` com `input[name=nome]` (maxlength 9) e botão de enviar · `[data-acao=comecar]` · `[data-acao=demo]` · `[data-acao=copiar]` · `[data-tira="<k>"]` em cada jogador sentado · `[data-tema-id="<id>"]` um por tema · `[data-modo-id="claro"]` e `[data-modo-id="escuro"]`.
Visão: `senta(k, jogador, animar)` · `sai(k)` (pode animar a saída; o lugar fica livre) · `conta(n)` (jogadores sentados) · `copiado(sim)`.
`s = {}`. Com `aviso`, mostrar o texto (ex.: "Áudios apagados.").
O núcleo chama `senta` para os lugares já ocupados logo depois de montar (com `animar=false`).

### semmic
`d = { motivo: 'seguro'|'negado'|'erro', texto }` · Ganchos: `[data-acao=falsa]` (usar voz de mentira) · `[data-acao=voltar]`.

### passe
`d = { jogador, motivo: 'gravar'|'palpitar'|'votar' }` · Gancho: `[data-acao=peguei]`.
Tela que esconde tudo até a pessoa certa pegar o celular: nome bem grande.

### junto
`d = { jogadores, motivo: 'noar'|'revelar', botao }` (`botao`: "Pôr no ar" ou "Revelar") · Gancho: `[data-acao=junto]`.

### gravar
`d = { jogador, pedaco: { txt, tom }, i, total, dur, ultimo }` (`i` de 0; `dur` em segundos)
Ganchos: `[data-acao=rec]` · `[data-acao=ouvir]` · `[data-acao=denovo]` · `[data-acao=proximo]`.
`r.dataset.estado = 'pronto'|'gravando'|'feito'|'vazio'` ("vazio": não ouviu nada, gravar de novo). Visão: `estado(e)`.
`s = { estado, amp, resta }`: `amp` de 0 a 1 (volume de agora), `resta` em segundos.
`ouvir`, `denovo` e `proximo` só fazem sentido em `feito`; a pele esconde fora dele.

### fita (a estrela: é a que o pessoal filma)
`d = { rodada, frase, total, cego, texto, pedacos: [{ txt, tom, jogador, ini, fim }], dur, elenco: [jogador], fora: jogador|null, palpites, botao }`
- `rodada` e `frase` de 0. `ini`/`fim`/`dur` em segundos do áudio emendado.
- `cego=true`: `texto` e cada `pedaco.txt` vêm `null` (ninguém pode ler a frase); `palpites` vem `null`. Quem fala e o tom aparecem nos dois modos.
- `cego=false`: `palpites = [{ jogador, palavras: [{ txt, ok }], pts, mult }]` (um por jogador; `mult` 2 = estava de fora; `palavras` vazio = não escreveu).
- `botao`: "próxima", "palpites" ou "placar".
Ganchos: `[data-acao=denovo]` · `[data-acao=proxima]` · `[data-acao=baixar]` (só com `cego=false`).
`r.dataset.fase = 'entrada'|'tocando'|'pergunta'|'fim'` (`pergunta`: acabou às cegas; `fim`: acabou revelada). Visão: `fase(nome)` · `pedaco(i)` quando muda quem fala (`-1`: ninguém).
`s = { fase, pos, amp, atual }`: `pos` em segundos do áudio, `amp` de 0 a 1, `atual` índice do pedaço.
"De novo" volta para `tocando` do começo; a pele precisa aguentar repetir.

### palpite
`d = { jogador, i, total, deFora, ultimo }` · Ganchos: `form[data-form=palpite]` com `input[name=palpite]` (maxlength 90) · `[data-acao=ouvir]` (liga e desliga) · `[data-acao=proximo]`.
Visão: `tocando(sim)`. `s = { tocando, amp }`. Na demonstração o núcleo digita no campo.

### placar
`d = { rodada, rodadas, fim, botao, linhas: [{ jogador, pontos, ganho, frac }] }` (já em ordem; `frac` de 0 a 1 para a barra) · Gancho: `[data-acao=seguir]`.

### voto
`d = { jogador, fitas: [{ i, texto }] }` · Ganchos: `[data-fita="<i>"]` na linha (escolher) · `[data-toca="<i>"]` (ouvir, liga e desliga) · `[data-acao=votar]`.
Visão: `escolhe(i)` · `tocando(i)` (`-1`: nenhuma). Podem ser até 24 fitas: a lista rola.

### final
`d = { campeoes: [jogador], empate, pontos, resto: [{ jogador, pontos }], fitas: [{ i, texto, melhor, votos }] }` (a mais votada vem primeiro, com `melhor=true`)
Ganchos: `[data-toca="<i>"]` · `[data-baixa="<i>"]` · `[data-acao=apagar]`. Visão: `tocando(i)`.

### espera
`d = { texto }`. Sem ganchos.

## 6. Tons

`pedaco.tom` é um destes: sussurrando, bravo, cantando ópera, narrador de futebol, robô, chorando, com sono, fofoqueiro, vilão de novela (a lista de verdade é `Object.keys(Voz.TONS)` sem `normal`). Cada pele dá um jeito de corpo para cada tom na fita.

## 7. Regras de tela

- Pouco texto. Nome literal em botão, nunca pergunta.
- Tudo cabe sem rolar num celular de 384×700 com 8 jogadores (só as listas de fitas do voto e do fim rolam).
- Alvo de toque de pelo menos 4.4em. `prefers-reduced-motion`: sem tremer nem piscar.
- Nada de rede: sem fonte, imagem ou script de fora.

## 8. Mudanças

Só quem cuida do núcleo altera este arquivo. Toda alteração depois da primeira versão entra aqui, com data, para as peles acompanharem.

### 2026-12-30: esclarecimentos do núcleo (nenhum gancho nem formato mudou)

- **Ordem ao montar**: `telas.<tela>(r, d)` roda primeiro; logo depois, sem quadro no meio, o núcleo chama os métodos do estado inicial e liga `disabled`/`aria-pressed`. Sala: `senta(...)` de cada ocupado e `conta(n)`. Gravar: `estado('pronto')`. Fita: `fase('entrada')`. Palpite: `tocando(false)`. Voto e final não recebem chamada inicial. `r.dataset.estado` / `r.dataset.fase` são escritos logo antes do método correspondente.
- **Fita, sequência**: `fase('entrada')` → 0,75 s → `fase('tocando')` → `pedaco(0)`, `pedaco(1)`... → `pedaco(-1)` → `fase('pergunta'|'fim')`. `pedaco(i)` só é chamado quando `i` muda. "De novo" no meio da fala: `pedaco(-1)` e `fase('tocando')` outra vez. Quem apaga o texto às cegas é o núcleo (vem `null`); `cego` não vira `data-*`, a pele que quiser escreve o seu.
- **Gravar**: `s.resta` é `dur` em `pronto` e 0 em `feito`/`vazio`; com voz de mentira a gravação pode durar mais que `dur`, então `resta` pode passar dele. Tocar em `rec` durante `gravando` encerra antes da hora.
- **`aria-pressed`** é ligado pelo núcleo em `[data-tema-id]`, `[data-modo-id]`, `[data-fita]`, `[data-toca]` e no `[data-acao=ouvir]` do palpite.
- **`disabled`** é ligado pelo núcleo em `[data-acao=comecar]` (menos de `min`), no botão de enviar do `form[data-form=entrar]` (sala cheia) e em `[data-acao=votar]` (nada escolhido). Clique em elemento `disabled` é ignorado.
- **Cliques**: vale o gancho mais próximo do ponto tocado, então `[data-toca]` pode ficar dentro de `[data-fita]` (ouvir não escolhe). Os sete atributos `data-acao`, `data-tira`, `data-tema-id`, `data-modo-id`, `data-fita`, `data-toca` e `data-baixa` são reservados aos ganchos.
- **Sala, `sai(k)`**: o lugar pode ser ocupado de novo com a saída ainda animando (`senta(k)` chega antes do fim). Tire o `data-tira` de quem está saindo.
- **Sala, `d`**: `link` é `bocaaboca.rascunhos.app/<codigo>`, até 32 letras; copiar leva `https://` na frente. `temas` traz só as peles que carregaram, na ordem do `index.html`.
- **Troca de tema ou modo**: o núcleo monta a sala de novo e devolve o nome que estava sendo digitado e o foco. Se o sistema mudar de claro para escuro no meio da partida, muda só o `body`, sem remontar: a cor tem que vir do CSS, não do `d.modo`.
- **Textos**: nomes, frases e palpites chegam crus. A pele escapa tudo antes de pôr em `innerHTML`.
- **Barra da demonstração** (`#demo`): fundo `--bb-tinta`, letra `--bb-fundo`, bolinha `--bb-destaque`. Ela diminui o palco em 3,6em. Ganchos `[data-acao=pular]` e `[data-acao=sairdemo]`, fora do `#palco`.
- **`fontes/fontes.css` não existe mais**: cada pele declara os seus `@font-face`.

### 2026-12-30: salas de verdade

- O modo sala e a primeira tela (`inicio`) estão em `CONTRATO-SALAS.md`. O seletor de tema e a Demonstração foram para lá.
- Toda tela recebe `d.manda` (`true` no modo de um celular só).
- O `index.html` usa endereços a partir da raiz do site (`/nucleo/...`), porque a página também abre em `/PATO-482`. Nada de script ou estilo embutido: a CSP de produção só aceita arquivo do próprio site (atributo `style` pode).

### 2026-12-31: forma do palco (celular em pé × computador deitado)

O núcleo põe `body[data-forma]`, sempre presente, e troca sozinho quando a janela muda:

- `alto`: o palco de sempre, em pé, com no máximo 480px de largura e `1em = 10px` em 384px.
- `largo`: janela com pelo menos 900px de largura e proporção de pelo menos 5:4. O palco ocupa a
  janela inteira e `1em = 10px` numa janela de 1280 × 720 (a conta usa a menor das duas medidas,
  então o desenho de 128em × 72em sempre cabe; sobra para os lados ou para baixo conforme a janela).

Regras para a pele:

- No `largo` a tela não é o celular esticado nem o celular centrado com barras: é outro arranjo,
  que usa a largura (duas colunas, palco ao lado dos controles, lista em grade).
- O arranjo sai só do CSS, em `body[data-forma=largo]`. O HTML, os ganchos e a visão são os mesmos.
  A pele pode acrescentar elementos só de enfeite, sem gancho.
- A forma pode trocar com a tela montada (girar o tablet, redimensionar a janela): nada pode
  depender de medida tirada na montagem sem refazer em `quadro`.
- O fundo da pele cobre a janela toda nas duas formas, sem faixa lisa dos lados.
- O `alto` não muda de aparência com esta mudança.
