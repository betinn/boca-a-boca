/* Seletor de tema e modo na primeira tela: as 4 combinações, o que fica guardado e o modo que segue o sistema. */
const { TEMAS, MODOS, NOMES, rodar, exigirTema } = require('./comum.js');

rodar('seletor de tema', async ({ ok, abrir }) => {
  const corpo = (p) => p.evaluate(() => document.body.dataset.tema + '/' + document.body.dataset.modo);
  // troca de tema e aviso do sistema levam um ou dois quadros para chegar ao body
  const vira = async (p, alvo) => { await p.waitForFunction((a) => document.body.dataset.tema + '/' + document.body.dataset.modo === a, alvo, { timeout: 4000 }).catch(() => {}); return await corpo(p) === alvo; };
  const recarregar = async (p) => { await p.reload(); await p.waitForSelector('#palco[data-tela=inicio]'); };
  const guardado = (p) => p.evaluate(() => [localStorage.getItem('bb-tema'), localStorage.getItem('bb-modo')].join('/'));

  /* sem escolha: radio, e o modo segue o sistema, até quando ele muda com o jogo aberto */
  for (const [sistema, modo] of [['light', 'claro'], ['dark', 'escuro']]) {
    const jg = await abrir({ contexto: { colorScheme: sistema } }), { p } = jg;
    ok(await corpo(p) === `radio/${modo}`, `sistema ${sistema}: ficou ${await corpo(p)}`);
    const outro = sistema === 'light' ? ['dark', 'escuro'] : ['light', 'claro']; await p.emulateMedia({ colorScheme: outro[0] });
    ok(await vira(p, `radio/${outro[1]}`), `sistema mudou para ${outro[0]} e ficou ${await corpo(p)}`); await jg.fechar();
  }

  /* as 4 combinações, com o sistema no modo contrário ao escolhido */
  for (const tema of TEMAS) for (const modo of MODOS) {
    const alvo = `${tema}/${modo}`, jg = await abrir({ contexto: { colorScheme: modo === 'claro' ? 'dark' : 'light' } }), { p } = jg;
    try {
      if (!await p.evaluate((t) => !!window.Peles[t], tema)) { ok(false, `tema ${tema} ausente`); continue; }
      await p.fill('[data-form=sala] input[name=nome]', NOMES[3]);
      await jg.toque(`[data-tema-id=${tema}]`); await jg.toque(`[data-modo-id=${modo}]`);
      ok(await vira(p, alvo), `escolhi ${alvo} e ficou ${await corpo(p)}`); ok(await guardado(p) === alvo, `${alvo}: guardado ${await guardado(p)}`);
      ok(await p.inputValue('[data-form=sala] input[name=nome]') === NOMES[3], `${alvo}: a troca perdeu o nome que estava escrito`);
      const marca = await p.evaluate(() => ['tema', 'modo'].map((x) => [...document.querySelectorAll(`[data-${x}-id][aria-pressed=true]`)].map((e) => e.dataset[x + 'Id']).join()).join('/'));
      ok(marca === alvo, `${alvo}: botões marcados ${marca}`);
      const cor = await p.evaluate(([t, m]) => [document.querySelector('meta[name=theme-color]').content, window.Peles[t].fundo[m]], [tema, modo]); ok(cor[0] === cor[1], `${alvo}: theme-color ${cor}`);
      await recarregar(p); ok(await corpo(p) === alvo, `${alvo}: recarregou e virou ${await corpo(p)}`);
    } finally { await jg.fechar(); }
  }

  /* a URL vale só para a visita */
  const jg = await abrir({ contexto: { colorScheme: 'light' } }), { p } = jg, base = p.url();
  await jg.toque('[data-modo-id=claro]'); await p.goto(base + '?tema=radio&modo=escuro'); await p.waitForSelector('#palco[data-tela=inicio]');
  await exigirTema(p, 'radio', 'escuro'); await p.goto(base); await p.waitForSelector('#palco[data-tela=inicio]');
  ok(await corpo(p) === 'radio/claro', 'a URL gravou a escolha: ' + await corpo(p)); await jg.fechar();
});
