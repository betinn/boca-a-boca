/* Dois jogadores empatados em primeiro: os dois ganham. Uso: node testes/empate.js [radio|bocao] [claro|escuro] */
const { opcoes, rodar } = require('./comum.js');
const { tema, modo } = opcoes();

rodar(`empate ${tema} ${modo}`, async ({ ok, abrir }) => {
  const jg = await abrir({ tema, modo }), { p } = jg;
  await jg.demo();
  for (let i = 0; i < 40 && await p.evaluate(() => Jogo.E.fase) !== 'voto'; i++) { await jg.pular(); await p.waitForTimeout(50); }
  const nomes = await p.evaluate(() => { Jogo.E.pontos = [40, 52, 52, 31]; return Jogo.E.jog.map((x) => x.nome); });
  await jg.pular(); const d = await jg.chega('final');
  ok(d.empate === true && d.pontos === 52 && d.campeoes.map((x) => x.nome).join() === [nomes[1], nomes[2]].join(), 'campeões do empate: ' + JSON.stringify(d.campeoes));
  ok(d.resto.map((x) => x.jogador.nome + x.pontos).join() === [nomes[0] + 40, nomes[3] + 31].join(), 'resto do empate: ' + JSON.stringify(d.resto));
  await jg.mostra([...nomes, 52, 40, 31], 'final'); await jg.fechar();
});
