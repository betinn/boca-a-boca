/* Partida inteira em rede: cada jogador num navegador separado, contra o servidor de salas local.
   Uso: node testes/sala.js [radio|bocao] [claro|escuro] [3 a 8] */
const { opcoes, rodar } = require('./comum.js'), { partida } = require('./rede.js');
const o = opcoes();
rodar(`sala ${o.tema} ${o.modo} de ${o.n}`, (t) => partida(t, o), { salas: true });
