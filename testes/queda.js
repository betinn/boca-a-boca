/* Quedas e portas fechadas. Uso: node testes/queda.js [volta|abandono|dono|portas] [radio|bocao]   (sem parte: todas) */
const { NOMES, rodar } = require('./comum.js');
const { MIC, retrato, juntos, enviar, criar, convidar, montar, robos, gravarTudo, palpitar } = require('./rede.js');
const args = process.argv.slice(2), tema = args.includes('bocao') ? 'bocao' : 'radio', o = { tema, modo: 'claro' };
const eMeu = (d, j) => d.jogadores.find((x) => x.nome === j.nome);
// atalho do dono para as partes que o teste não olha: pede ao servidor para seguir até a fase e a rodada
async function seguirAte(dono, fase, rodada) {
  for (let i = 0; i < 60; i++) {
    const r = await retrato(dono); if (r.fase === fase && r.rodada === rodada) return;
    await dono.p.evaluate(() => { const x = Jogo.rede.retrato; Rede.mandar(x.cursor == null ? { t: 'seguir', fase: x.fase } : { t: 'seguir', fase: x.fase, cursor: x.cursor }); });
    await dono.p.waitForFunction((a) => { const x = Jogo.rede.retrato; return [x.fase, x.rodada, x.cursor].join() !== a; }, [r.fase, r.rodada, r.cursor].join(), { timeout: 8000 });
  }
  throw new Error(`não cheguei a ${fase} da rodada ${rodada + 1}`);
}
const zero = (d, nome) => { const p = d.palpites.find((x) => x.jogador.nome === nome); return p.pts === 0 && p.palavras.length === 0; };

const PARTES = {
  /* a mesma pessoa recarrega a página em cada fase e cai de volta na tela certa */
  async volta(t) {
    const { ok } = t, { js } = await montar(t, o, NOMES.slice(0, 3)), [dono, , duda] = js, fases = [];
    const volta = async (onde, tela, parte) => { await duda.recarregar(); const d = await duda.em(tela, parte); ok((await retrato(duda)).eu === 2, `${onde}: voltou em outro lugar`); fases.push(onde); return d; };
    await volta('sala', 'sala', { sala: true }); await dono.acao('comecar');

    for (let i = 0; i < 2; i++) { await duda.em('gravar', { i }); ok(await duda.gravar(), 'gravação não saiu'); await duda.acao('proximo'); }
    await duda.em('gravar', { i: 2 }); await duda.p.waitForFunction(() => Jogo.rede.retrato.meus.filter((x) => x.ok).length === 2);
    const g = await volta('gravar', 'gravar', { i: 2 }); ok(g.total === 4, 'gravar: total depois da volta ' + g.total);
    await gravarTudo(t, duda); await duda.em('aguarde', { motivo: 'gravar' }); await volta('aguarde da gravação', 'aguarde', { motivo: 'gravar' });
    await juntos(js.slice(0, 2), (j) => gravarTudo(t, j));

    await juntos(js, (j) => j.em('fita', { frase: 0, cego: true })); await dono.acao('proxima'); await duda.em('fita', { frase: 1, cego: true });
    const as = await volta('fita às cegas', 'fita', { frase: 1, cego: true }); ok(as.texto === null, 'a volta trouxe o texto'); await duda.fase('tocando');
    ok(as.dur === (await dono.em('fita', { frase: 1 })).dur, 'fita com outra duração depois da volta');
    await dono.acao('proxima'); await dono.em('fita', { frase: 2 }); await dono.acao('proxima');

    await duda.em('palpite', { i: 0 }); await volta('palpite', 'palpite', { i: 0 });
    // a rede pisca para todos: aparece "reconectando", e a tela e o que estava escrito ficam
    await duda.p.fill('[data-form=palpite] input[name=palpite]', 'o pato'); await dono.em('palpite', { i: 0 });
    const barras = juntos(js, (j) => j.p.waitForSelector('#rede', { state: 'visible', timeout: 5000 })); t.srv.cortar(); await barras;
    await juntos(js, (j) => j.p.waitForSelector('#rede', { state: 'hidden', timeout: 10000 }));
    ok(await duda.p.inputValue('[data-form=palpite] input[name=palpite]') === 'o pato', 'a queda apagou o palpite escrito'); fases.push('rede piscou');
    await palpitar(duda, ['o pato', 'a', 'o']); await duda.em('aguarde', { motivo: 'palpite' }); await volta('aguarde do palpite', 'aguarde', { motivo: 'palpite' });
    await juntos(js.slice(0, 2), (j) => palpitar(j, ['', '', '']));

    await duda.em('fita', { frase: 0, cego: false }); const re = await volta('fita revelada', 'fita', { frase: 0, cego: false }); ok(re.texto && re.palpites.length === 3, 'revelada incompleta'); await duda.fase('fim');
    await seguirAte(dono, 'placar', 0); await duda.em('placar', { rodada: 0 }); await volta('placar', 'placar', { rodada: 0 });
    await seguirAte(dono, 'voto', 2); await duda.em('voto'); const v = await volta('voto', 'voto'); ok(v.fitas.length === 9 && v.fitas.every((f) => !f.tem), 'voto: quem voltou não tem os áudios antigos');
    ok(await duda.p.locator('#palco [data-toca="0"]').isDisabled(), 'voto: ouvir ligado sem áudio');
    await juntos(js, async (j) => { await j.em('voto'); await j.toque('#palco [data-fita="4"]'); await j.acao('votar'); });
    ok((await duda.em('final')).fitas[0].votos === 3, 'final: votos'); await volta('final', 'final'); ok(await duda.p.locator('#palco [data-baixa="4"]').isDisabled(), 'final: baixar ligado sem áudio');

    // partida nova com a mesma gente
    await dono.acao('denovo'); await juntos(js, (j) => j.em('gravar', { i: 0 })); ok((await retrato(dono)).rodada === 0, 'partida nova deveria começar na rodada 1');
    console.log('  voltou em: ' + fases.join(', ')); await juntos(js, (j) => j.fechar());
  },

  /* fecha a aba no meio da gravação: o dono segue sem esperar e a partida chega ao fim */
  async abandono(t) {
    const { ok } = t, { js } = await montar(t, o, NOMES.slice(0, 3)), [dono, caio, duda] = js, dois = [dono, caio];
    await dono.acao('comecar'); await duda.em('gravar', { i: 0 }); ok(await duda.gravar(), 'gravação não saiu'); await duda.p.waitForFunction(() => Jogo.rede.retrato.meus.some((x) => x.ok));
    await duda.acao('proximo'); await duda.em('gravar', { i: 1 }); await duda.acao('rec'); await duda.fechar();
    await juntos(dois, (j) => gravarTudo(t, j)); await juntos(dois, (j) => j.em('aguarde', { motivo: 'gravar' }));
    await dono.p.waitForFunction(() => { const x = window.__bb.d.jogadores.find((q) => q.nome === 'Duda'); return !x.on && !x.pronto; }, null, { timeout: 60000 });
    ok(!await caio.p.locator('#palco [data-acao=seguir]').count(), 'quem não manda vê "Seguir sem esperar"'); await dono.acao('seguir');
    const f = await juntos(dois, (j) => j.em('fita', { frase: 0, cego: true })), tem = (await retrato(dono)).frases.flatMap((x) => x.pedacos.filter((q) => q.dono === 2).map((q) => q.tem));
    ok(tem.filter(Boolean).length === 1 && tem.length === 4, 'pedaços de quem saiu: ' + tem); ok(f[0].dur === f[1].dur, 'fita com silêncio de tamanhos diferentes');
    const mudo = await dono.p.evaluate(() => { const i = Jogo.rede.retrato.frases.findIndex((x) => x.pedacos.some((q) => !q.tem)), k = Jogo.rede.retrato.frases[i].pedacos.findIndex((q) => !q.tem); return [i, k]; });
    await seguirAte(dono, 'noar', 0); for (let i = 0; i < mudo[0]; i++) { await dono.acao('proxima'); await dono.em('fita', { frase: i + 1 }); }
    const m = await dono.em('fita', { frase: mudo[0] }), x = m.pedacos[mudo[1]]; ok(Math.abs(x.fim - x.ini - 0.4) < 0.02, `pedaço que faltou deveria virar 0,4 s de silêncio: ${(x.fim - x.ini).toFixed(2)} s`);
    ok(await dono.p.evaluate(([i, a, b]) => { const s = Jogo.rede.fitas.find((q) => q.rodada === 0 && q.frase === i).amostras; return s.slice(Math.ceil(a * 16000), Math.floor(b * 16000)).every((v) => v === 0); }, [mudo[0], x.ini, x.fim]), 'pedaço que faltou não está mudo');
    await seguirAte(dono, 'palpite', 0); await juntos(dois, (j) => palpitar(j, ['o', 'a', 'o a'])); await dono.em('aguarde', { motivo: 'palpite' }); await dono.acao('seguir');
    const r = await dono.em('fita', { frase: 0, cego: false }); ok(zero(r, 'Duda'), 'palpite de quem saiu deveria valer zero: ' + JSON.stringify(r.palpites)); await dono.fase('fim');
    await seguirAte(dono, 'placar', 0); const p = await caio.em('placar'); ok(p.linhas.find((l) => l.jogador.nome === 'Duda').pontos === 0, 'placar de quem saiu');

    // rodada 2 pelos botões, sem Duda; a 3 pelo atalho
    await dono.acao('seguir'); await juntos(dois, (j) => gravarTudo(t, j)); await dono.em('aguarde'); await dono.acao('seguir');
    for (let i = 0; i < 3; i++) { await juntos(dois, (j) => j.em('fita', { rodada: 1, frase: i, cego: true })); await dono.acao('proxima'); }
    await juntos(dois, (j) => palpitar(j, ['', '', ''])); await dono.em('aguarde'); await dono.acao('seguir'); await juntos(dois, (j) => j.em('fita', { rodada: 1, frase: 0, cego: false }));
    await seguirAte(dono, 'voto', 2); await juntos(dois, async (j) => { await j.em('voto'); await j.toque('#palco [data-fita="1"]'); await j.acao('votar'); }); await dono.em('aguarde', { motivo: 'voto' }); await dono.acao('seguir');
    const d = (await juntos(dois, (j) => j.em('final')))[0]; ok(d.fitas[0].i === 1 && d.fitas[0].votos === 2, 'final: ' + JSON.stringify(d.fitas[0]));
    ok(await dono.p.locator('#palco [data-acao=denovo]').isDisabled(), '"Jogar de novo" ligado com 2 pessoas'); console.log('  sem Duda: silêncio no lugar, palpite zero, partida até o fim'); await juntos(dois, (j) => j.fechar());
  },

  /* o dono cai: o cargo passa adiante, na sala e no meio da partida */
  async dono(t) {
    const { ok } = t, { js, codigo } = await montar(t, o, NOMES.slice(0, 4)), [bia, caio, duda, leo] = js, passou = { sala: true, manda: true };
    await bia.fechar(); await caio.em('sala', passou, 30000); await duda.em('sala', { quemManda: 'Caio', manda: false });
    ok(!await duda.p.locator('#palco [data-acao=comecar], #palco [data-tira]').count(), 'quem não manda vê botões do dono');
    await caio.toque('#palco [data-tira="0"]'); await duda.p.waitForFunction(() => Jogo.rede.retrato.jogadores.length === 3); await caio.acao('comecar');
    await juntos([caio, duda, leo], (j) => j.em('gravar', { i: 0 }));
    const fora = await convidar(t, o, codigo, 'Rafa'); await fora.p.waitForFunction(() => document.querySelector('#palco').textContent.includes('Partida em andamento'), null, { timeout: 8000 });
    ok(await fora.tela() === 'inicio' && !(await retrato(caio)).jogadores.some((x) => x.nome === 'Rafa'), 'entrou no meio da partida'); await fora.fechar();
    await juntos([caio, duda, leo], (j) => gravarTudo(t, j)); await juntos([caio, duda, leo], (j) => j.em('fita', { frase: 0, cego: true })); ok(!await duda.p.locator('#palco [data-acao=proxima]').count(), 'Duda não manda ainda');
    await caio.fechar(); await duda.em('fita', { frase: 0, manda: true, quemManda: 'Duda' }); await leo.em('fita', { manda: false, quemManda: 'Duda' });
    await duda.acao('proxima'); await juntos([duda, leo], (j) => j.em('fita', { frase: 1 })); console.log('  o cargo passou de Bia a Caio na sala e de Caio a Duda no meio da fita'); await juntos([duda, leo], (j) => j.fechar());
  },

  /* sala cheia, inexistente, endereço torto, jogador tirado e a mesma sala em outra aba */
  async portas(t) {
    const { ok } = t, dono = await t.abrir({ ...o, contexto: MIC }), codigo = await criar(dono, NOMES[0]), avisa = async (j, texto, onde) => {
      await j.p.waitForFunction((x) => document.querySelector('#palco').textContent.includes(x), texto, { timeout: 8000 }).catch(() => {});
      ok(await j.tela() === 'inicio' && (await j.p.evaluate(() => document.querySelector('#palco').textContent)).includes(texto), `${onde}: esperava o aviso "${texto}" no início`); };
    const caio = await convidar(t, o, codigo, NOMES[1]); await caio.em('sala', { manda: false }); dono.nome = NOMES[0];
    await dono.toque('#palco [data-tira="1"]'); await avisa(caio, 'Você foi tirado da sala', 'tirado'); await caio.p.waitForTimeout(1500); ok((await retrato(dono)).jogadores.length === 1, 'o tirado voltou sozinho'); await caio.fechar();

    // código digitado, com a sala que não existe e depois a certa
    const duda = await t.abrir({ ...o, contexto: MIC }), outro = codigo.replace(/\d{3}$/, (x) => String((Number(x) + 1) % 1000).padStart(3, '0')); await duda.em('inicio'); await duda.acao('com-codigo');
    await duda.p.fill('[data-form=sala] input[name=codigo]', outro); await enviar(duda, 'Duda'); await avisa(duda, 'Essa sala não existe', 'código que não existe');
    await duda.p.fill('[data-form=sala] input[name=codigo]', codigo.toLowerCase().replace('-', '')); await enviar(duda, 'Duda'); await duda.em('sala', { sala: true });
    await duda.acao('sair'); await duda.em('inicio'); await dono.p.waitForFunction(() => Jogo.rede.retrato.jogadores.length === 1); await duda.fechar();

    const perdido = await convidar(t, o, outro, 'Malu'); await avisa(perdido, 'Essa sala não existe', 'convite de sala que não existe'); await perdido.fechar();
    const rs = await robos(t, codigo, NOMES.slice(1)); await dono.p.waitForFunction(() => Jogo.rede.retrato.jogadores.length === 8);
    const nono = await convidar(t, o, codigo, 'Nono'); await avisa(nono, 'Sala cheia', 'sala cheia'); await nono.fechar(); await rs.fechar();

    // endereço em minúsculas, sem hífen e com barra no fim
    const torto = await t.abrir({ ...o, caminho: codigo.toLowerCase().replace('-', '') + '/' }); ok((await torto.em('inicio')).codigo === codigo, 'endereço em minúsculas e sem hífen não foi entendido'); await torto.fechar();
    const aba = await dono.ctx.newPage(); await aba.goto(dono.p.url()); await aba.waitForSelector('#palco[data-tela=sala]'); await avisa(dono, 'Sala aberta em outra aba', 'segunda aba');
    console.log('  tirado, inexistente, cheia, endereço torto e segunda aba: avisos certos'); await dono.fechar();
  },
};
const partes = Object.keys(PARTES).filter((x) => args.includes(x));
(async () => { let ruim = 0; for (const x of partes.length ? partes : Object.keys(PARTES)) { await rodar(`queda, ${x}, ${tema}`, PARTES[x], { salas: true }); ruim |= process.exitCode; } process.exitCode = ruim; })();
