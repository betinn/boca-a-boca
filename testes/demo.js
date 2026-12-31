/* Modo Demonstração: sozinho do começo ao fim, com "pular fase", e o jogo sem microfone (voz de mentira).
   Uso: node testes/demo.js [radio|bocao] [claro|escuro] */
const { NOMES, opcoes, rodar } = require('./comum.js');
const { tema, modo } = opcoes();

rodar(`demonstração ${tema} ${modo}`, async ({ ok, abrir, srv }) => {
  /* 1) a primeira rodada inteira sem tocar em nada; as outras duas puladas; o voto sozinho até o fim */
  { const jg = await abrir({ tema, modo }), { p } = jg, t0 = Date.now(), vistas = new Set();
    await jg.demo(); ok(await p.isVisible('#demo'), 'barra da demonstração escondida');
    const anda = async (fim) => { // só olha, até a condição valer
      for (const ate = Date.now() + 300000; Date.now() < ate;) {
        const s = await p.evaluate(() => { const b = window.__bb; return { fase: Jogo.E.fase, rodada: Jogo.E.rodada, vistas: b.hist.map((x) => x.tela + (x.tela === 'fita' ? (x.d.cego ? ' às cegas' : ' revelada') : '')) }; });
        s.vistas.forEach((v) => vistas.add(v)); if (fim(s)) return; await p.waitForTimeout(200);
      }
      throw new Error('a demonstração parou no caminho, em ' + await jg.tela());
    };
    await anda((s) => s.rodada === 1); const sozinha = ((Date.now() - t0) / 1000).toFixed(0);
    ok(await p.evaluate(() => Jogo.E.todas.length) === 4, 'a rodada automática não somou 4 fitas');
    for (let i = 0; i < 20 && await p.evaluate(() => Jogo.E.fase) !== 'voto'; i++) { await jg.pular(); await p.waitForTimeout(100); }
    await anda((s) => s.fase === 'final');
    for (const t of ['inicio', 'passe', 'gravar', 'junto', 'fita às cegas', 'palpite', 'fita revelada', 'placar', 'voto', 'final']) ok(vistas.has(t), `demonstração não passou por "${t}"`);
    const fim = await p.evaluate(() => ({ fitas: Jogo.E.todas.length, votos: Jogo.E.votos.filter((v) => v >= 0).length, pontos: Jogo.E.pontos }));
    ok(fim.fitas === 12 && fim.votos === 4, 'demonstração incompleta: ' + JSON.stringify(fim));
    console.log(`  uma rodada sozinha: ${sozinha} s; fim com pontos ${fim.pontos}`);
    await jg.toque('#demo [data-acao=sairdemo]'); await p.waitForSelector('#palco[data-tela=inicio]');
    ok(await p.evaluate(() => Jogo.E.todas.length) === 0 && !await p.isVisible('#demo'), 'sair da demonstração não limpou'); await jg.fechar(); }

  /* 2) com "pular fase" */
  { const jg = await abrir({ tema, modo }), { p } = jg, fases = [], agora = () => p.evaluate(() => Jogo.E.fase + (Jogo.E.rodada + 1));
    await jg.demo();
    for (let i = 0; i < 40; i++) {
      const f = await agora(); fases.push(f); if (f.startsWith('final')) break;
      await jg.toque('#demo [data-acao=pular]'); await p.waitForFunction((a) => Jogo.E.fase + (Jogo.E.rodada + 1) !== a, f, { timeout: 20000 }); await p.waitForTimeout(150);
    }
    ok(await jg.tela() === 'final', 'pular fase não chegou ao fim: ' + fases.join(' > '));
    console.log(`  pular fase: ${fases.join(' > ')}`); await jg.fechar(); }

  /* 3) endereço sem https: o navegador nega o microfone, aparece "Sem microfone" e dá para seguir com voz de mentira */
  { const jg = await abrir({ tema, modo, base: `http://boca.test:${srv.porta}/` }), { p } = jg;
    ok(!await p.evaluate(() => window.isSecureContext), 'o endereço de teste deveria ser inseguro');
    await jg.local(); await jg.sentar(NOMES.slice(0, 3)); await jg.toque('[data-acao=comecar]');
    ok((await jg.chega('semmic')).motivo === 'seguro', 'motivo da tela sem microfone');
    await jg.acao('voltar'); await jg.chega('sala'); await jg.toque('[data-acao=comecar]'); await jg.chega('semmic');
    await jg.acao('falsa'); await jg.chega('passe'); await jg.acao('peguei'); await jg.chega('gravar'); await jg.acao('rec'); await jg.estado('feito');
    console.log('  sem https: avisou e a voz de mentira gravou'); await jg.fechar(); }
});
