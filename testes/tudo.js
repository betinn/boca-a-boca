/* Roda todos os testes. Os de tela vão em paralelo (BB_PARALELO, padrão 3, ou 2 no GitHub), cada um com servidor e
   navegador próprios. Com muitos navegadores ao mesmo tempo o Chrome perde o dispositivo de áudio e a gravação falha. */
const { spawn } = require('child_process'), path = require('path');
// as mais demoradas primeiro, para não sobrar uma longa sozinha no fim
const LISTA = ['regras', 'demo radio claro', 'demo bocao escuro', 'partida radio escuro 4', 'partida bocao escuro 4', 'partida radio claro 3', 'partida bocao claro 3',
  'oito radio claro', 'oito bocao escuro', 'sala radio claro 3', 'sala radio escuro 4', 'sala bocao claro 3', 'sala bocao escuro 4',
  'queda dono radio', 'queda volta bocao', 'queda abandono radio', 'queda portas bocao', 'seletor', 'empate radio claro', 'empate bocao claro'];

const um = (linha) => new Promise((certo) => {
  const [arq, ...args] = linha.split(' '); let txt = '';
  const f = spawn(process.execPath, [path.join(__dirname, arq + '.js'), ...args]);
  f.stdout.on('data', (b) => { txt += b; }); f.stderr.on('data', (b) => { txt += b; });
  f.on('close', (cod) => { console.log(`[${cod === 0 ? 'ok' : 'FALHOU'}] ${linha}\n${txt.trimEnd()}\n`); certo(cod === 0 ? null : linha); });
});

(async () => {
  const t0 = Date.now();
  require('./fala-wav.js').garantir();
  const fila = LISTA.slice(), ruins = [];
  const operario = async () => { while (fila.length) { const r = await um(fila.shift()); if (r) ruins.push(r); } };
  await Promise.all(Array.from({ length: Math.max(1, Number(process.env.BB_PARALELO) || (process.env.CI ? 2 : 3)) }, operario));
  console.log(ruins.length ? `${ruins.length} de ${LISTA.length} falharam: ${ruins.join('; ')}` : `${LISTA.length} testes: tudo certo`, `(${((Date.now() - t0) / 60000).toFixed(1)} min)`);
  process.exitCode = ruins.length ? 1 : 0;
})();
