/* As mesmas partidas em rede, de 3 e de 4, com um jogador recarregando a página no meio, contra um endereço publicado.
   Uso: node testes/publicado.js https://endereco/ [radio|bocao] [claro|escuro] */
const { rodar } = require('./comum.js'), { partida } = require('./rede.js');
let url; try { url = new URL(process.argv[2]); } catch (e) { console.log('Uso: node testes/publicado.js https://endereco/'); process.exit(2); }
const tema = process.argv.includes('bocao') ? 'bocao' : 'radio', modo = process.argv.includes('escuro') ? 'escuro' : 'claro';
rodar(`publicado em ${url.host}`, async (t) => { for (const n of [3, 4]) { console.log(` de ${n}:`); await partida(t, { tema, modo, n, voltas: true }); } }, { fora: url.origin + '/' });
