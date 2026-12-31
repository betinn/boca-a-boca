/* Sala cheia (8 jogadores) num celular baixo, 384x700, com voz de mentira, e depois em rede: regras com 8 e tudo cabendo na tela.
   Uso: node testes/oito.js [radio|bocao] [claro|escuro] */
const { NOMES, opcoes, rodar } = require('./comum.js');
const { criar, robos } = require('./rede.js');
const { tema, modo } = opcoes();

rodar(`8 jogadores ${tema} ${modo}`, async (t) => {
  const { ok, abrir } = t;
  const jg = await abrir({ tema, modo, altura: 700 }), { p } = jg;
  await jg.chega('inicio'); await jg.cabe('início'); await jg.acao('com-codigo'); await jg.cabe('início, com código'); await jg.acao('local'); await jg.chega('sala');
  await jg.sentar(NOMES); ok(await p.locator('[data-tira]').count() === 8, 'não sentaram os 8'); await jg.mostra(NOMES, 'sala');
  ok(await p.locator('[data-form=entrar] button').isDisabled(), 'entrar deveria travar com a sala cheia'); await jg.cabe('sala');

  // tirar um jogador abre o lugar, e outro senta nele
  await jg.toque('[data-tira="3"]'); await p.waitForFunction(() => document.querySelectorAll('[data-tira]').length === 7);
  await jg.sentar([NOMES[3]]); await p.waitForFunction(() => document.querySelectorAll('[data-tira]').length === 8);

  await p.evaluate(() => { Jogo.iniciar({ falsa: true }); }); await jg.chega('passe'); await jg.cabe('passe');
  await jg.acao('peguei'); await jg.chega('gravar'); await jg.cabe('gravar'); await jg.acao('rec'); await jg.estado('feito'); await jg.cabe('gravar, feito');
  const st = await p.evaluate(() => ({ p: Jogo.E.dist.p, conf: Regras.conferir(Jogo.E.dist, 8), nomes: Jogo.E.jog.map((x) => x.nome), ks: new Set(Jogo.E.jog.map((x) => x.k)).size }));
  ok(st.p === 7 && !st.conf.length, 'distribuição com 8: ' + JSON.stringify(st)); ok(st.nomes.join() === NOMES.join(), 'ordem dos jogadores: ' + st.nomes);
  await jg.pular(); const ju = await jg.chega('junto'); ok(ju.jogadores.length === 8 && new Set(ju.jogadores.map((x) => x.k)).size === 8, 'junto sem os 8'); await jg.cabe('junto'); await jg.acao('junto');
  await jg.chega('fita'); await jg.fase('tocando'); await jg.cabe('fita às cegas, tocando'); await jg.fase('pergunta'); await jg.cabe('fita às cegas, fim');
  await jg.pular(); await jg.chega('passe'); await jg.acao('peguei'); await jg.chega('palpite'); await p.fill('[data-form=palpite] input[name=palpite]', 'o jacaré de pijama'); await jg.cabe('palpite');
  await jg.pular(); const fi = await jg.chega('fita'); ok(fi.palpites.length === 8, 'faltam palpites na fita'); await jg.fase('fim'); await jg.mostra(NOMES, 'fita revelada'); await jg.cabe('fita revelada');
  await jg.pular(); ok((await jg.chega('placar')).linhas.length === 8, 'faltam linhas no placar'); await jg.mostra(NOMES, 'placar'); await jg.cabe('placar');
  while (await p.evaluate(() => Jogo.E.fase) !== 'voto') await jg.pular();
  await jg.chega('passe'); await jg.acao('peguei'); ok((await jg.chega('voto')).fitas.length === 24, 'voto deveria ter 24 fitas'); await jg.cabe('voto');
  await jg.toque('#palco [data-fita="23"]'); ok(!await p.locator('[data-acao=votar]').isDisabled(), 'última fita não deu para escolher');
  await jg.pular(); ok((await jg.chega('final')).fitas.length === 24, 'fim deveria ter 24 fitas'); await jg.cabe('final');
  await jg.fechar();

  /* em rede: convite, sala com 8 e a espera pelos outros (os outros 7 são conexões sem tela) */
  const dono = await abrir({ tema, modo, altura: 700, contexto: { permissions: ['microphone'] } }), codigo = await criar(dono, NOMES[0]);
  const convite = await abrir({ tema, modo, altura: 700, caminho: codigo }); await convite.chega('inicio'); await convite.mostra([codigo], 'convite'); await convite.cabe('início, convidado'); await convite.fechar();
  const rs = await robos(t, codigo, NOMES.slice(1)); await dono.mostra(NOMES, 'sala em rede'); await dono.cabe('sala em rede');
  await dono.acao('comecar');
  for (let d = await dono.em('gravar'); ; d = await dono.em('gravar', { i: d.i + 1 })) { ok(await dono.gravar(), 'gravação não saiu'); await dono.acao('proximo'); if (d.ultimo) break; }
  await dono.em('aguarde'); await rs.pronto(NOMES[1]); await rs.cai(NOMES[2]);
  await dono.p.waitForFunction(([a, b]) => { const js = window.__bb.d.jogadores, v = (n) => js.find((j) => j.nome === n); return v(a).pronto && !v(b).on; }, [NOMES[1], NOMES[2]], { timeout: 8000 });
  await dono.mostra(NOMES.slice(1), 'aguarde'); // o próprio pode aparecer como "você"
  await dono.cabe('aguarde'); await rs.fechar(); await dono.fechar();
}, { salas: true });
