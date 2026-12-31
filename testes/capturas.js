/* Fotografa as telas principais em 384x700 e monta uma folha de contato para cada tema e modo, em testes/saida/.
   A primeira tela sai também sozinha, em inicio-<tema>-<modo>.png.
   Com "largo", fotografa no computador (1280x720) e os arquivos ganham o sufixo -largo.
   Uso: node testes/capturas.js [radio|bocao] [claro|escuro] [largo]   (sem tema nem modo: as 4 combinações) */
const fs = require('fs'), path = require('path');
const { TEMAS, MODOS, NOMES, rodar } = require('./comum.js');
const { criar, robos, gravarTudo } = require('./rede.js');
const SAIDA = path.join(__dirname, 'saida'), args = process.argv.slice(2);
const LARGO = args.includes('largo'), SUF = LARGO ? '-largo' : '', LARG = LARGO ? 640 : 384, COLS = LARGO ? 3 : 5;
const temas = TEMAS.filter((t) => args.includes(t)), modos = MODOS.filter((m) => args.includes(m));

async function fotografar(t) {
  const { nav, abrir, tema, modo } = t, fotos = [], novo = () => abrir({ tema, modo, altura: 700, contexto: LARGO ? { viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1, permissions: ['microphone'] } : { deviceScaleFactor: 2, permissions: ['microphone'] } });
  let jg = await novo(), { p } = jg;
  const foto = async (nome, titulo, ms = 900) => {
    await p.waitForTimeout(ms); const arq = path.join(SAIDA, `${tema}-${modo}${SUF}-${String(fotos.length + 1).padStart(2, '0')}-${nome}.png`);
    await p.screenshot({ path: arq }); fotos.push({ arq, titulo });
  };
  // em rede: um aparelho de verdade e três conexões sem tela
  await jg.em('inicio'); await foto('inicio', 'Início', 1300); fs.copyFileSync(fotos[0].arq, path.join(SAIDA, `inicio-${tema}-${modo}${SUF}.png`));
  jg.nome = NOMES[0]; const codigo = await criar(jg, NOMES[0]), rs = await robos(t, codigo, NOMES.slice(1, 4)); await jg.mostra(NOMES.slice(0, 4), 'sala'); await foto('sala', 'Sala', 1300);
  await jg.acao('comecar'); await gravarTudo(t, jg); await jg.em('aguarde'); await rs.pronto(NOMES[1]); await rs.cai(NOMES[3]); await foto('aguarde', 'Esperando os outros', 1300);
  await rs.fechar(); await jg.fechar();
  // o resto num celular só, com voz de mentira
  jg = await novo(); p = jg.p; await jg.local(); await jg.sentar(NOMES.slice(0, 4));
  await p.evaluate(() => { Jogo.iniciar({ falsa: true }); }); await jg.chega('passe'); await foto('passe', 'Passe (um celular só)');
  await jg.acao('peguei'); await jg.chega('gravar'); await jg.acao('rec'); await jg.estado('gravando'); await foto('gravacao', 'Gravação', 650);
  await jg.estado('feito'); await jg.pular(); await jg.chega('junto'); await jg.acao('junto');
  await jg.chega('fita'); await jg.fase('tocando'); await foto('fita-cega', 'Fita às cegas', 1500);
  await jg.pular(); await jg.chega('passe'); await jg.acao('peguei'); await jg.chega('palpite');
  await jg.pular(); await jg.chega('fita'); await jg.fase('fim'); await foto('fita-revelada', 'Fita revelada', 1200);
  await jg.pular(); await jg.chega('placar'); await foto('placar', 'Placar', 1600);
  while (await p.evaluate(() => Jogo.E.fase) !== 'voto') await jg.pular();
  await jg.chega('passe'); await jg.acao('peguei'); await jg.chega('voto'); await jg.toque('#palco [data-fita="1"]'); await foto('voto', 'Voto');
  await jg.pular(); await jg.chega('final'); await foto('fim', 'Fim', 1300);
  await jg.fechar();

  const folha = await (await nav.newContext({ viewport: { width: COLS * LARG + (COLS + 1) * 24, height: 400 } })).newPage();
  await folha.setContent(`<body style="margin:0;padding:24px;background:#0e0e10;color:#e9e6e1;font:650 19px system-ui"><div style="display:grid;grid-template-columns:repeat(${COLS},${LARG}px);gap:24px">${
    fotos.map((f) => `<div><div style="margin-bottom:10px">${f.titulo}</div><img src="data:image/png;base64,${fs.readFileSync(f.arq).toString('base64')}" width="${LARG}" style="display:block;border-radius:${LARGO ? 10 : 22}px"></div>`).join('')}</div></body>`);
  await folha.screenshot({ path: path.join(SAIDA, `folha-${tema}-${modo}${SUF}.png`), fullPage: true }); await folha.context().close();
  console.log(`  ${tema} ${modo}: ${fotos.length} telas e testes/saida/folha-${tema}-${modo}${SUF}.png`);
}

rodar('capturas', async (t) => {
  fs.mkdirSync(SAIDA, { recursive: true });
  for (const tema of temas.length ? temas : TEMAS) for (const modo of modos.length ? modos : MODOS) {
    try { await fotografar({ ...t, tema, modo }); } catch (e) { t.ok(false, `${tema} ${modo}: ${e.message.split('\n')[0]}`); }
  }
}, { salas: true });
