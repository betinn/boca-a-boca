/* Peças dos testes em rede: montar a sala, jogar uma partida inteira com vários aparelhos e conferir tudo. */
const fs = require('fs');
const { chapado, NOMES: TODOS } = require('./comum.js');
const Regras = require('../nucleo/regras.js'), BANCO = require('../dados/frases.json');
const TEXTOS = [...BANCO.curtas, ...BANCO.longas].map((f) => f.replace(/\d/g, ''));
const MIC = { permissions: ['microphone'] }, RODADAS = 3;
const retrato = (j) => j.p.evaluate(() => window.Jogo.rede.retrato);
const juntos = (js, fn) => Promise.all(js.map(fn));

/* ---------- entrar ---------- */
const enviar = async (j, nome) => { await j.p.fill('[data-form=sala] input[name=nome]', nome); await j.toque('[data-form=sala] button:not([type=button])'); };
// cria a sala pela tela e devolve o código
async function criar(j, nome) { await j.em('inicio'); await enviar(j, nome); return (await j.em('sala', { sala: true })).codigo; }
// um aparelho novo entra pelo endereço da sala
async function convidar(t, o, codigo, nome) {
  const j = await t.abrir(Object.assign({}, o, { caminho: codigo, contexto: MIC })), d = await j.em('inicio');
  t.ok(d.codigo === codigo, `convite de ${codigo}: a tela recebeu ${d.codigo}`); await enviar(j, nome); return j;
}
async function montar(t, o, nomes) {
  const dono = await t.abrir(Object.assign({}, o, { contexto: MIC })), codigo = await criar(dono, nomes[0]), js = [dono];
  for (const nome of nomes.slice(1)) { const j = await convidar(t, o, codigo, nome); await j.em('sala', { sala: true }); js.push(j); }
  js.forEach((j, k) => { j.nome = nomes[k]; j.k = k; });
  return { js, codigo };
}

/* robos(t, codigo, nomes): conexões sem tela, para encher a sala. { pronto(nome), cai(nome), fechar() } */
async function robos(t, codigo, nomes) {
  const p = await t.nav.newPage(), url = t.srv.url.replace(/^http/, 'ws') + 'ws';
  await p.evaluate(async ([u, sala, ns]) => {
    window.rs = {};
    for (const nome of ns) await new Promise((certo, errado) => {
      const ws = new WebSocket(u), r = rs[nome] = { ws, sala: null };
      ws.onopen = () => ws.send(JSON.stringify({ t: 'entrar', sala, nome, id: Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('') }));
      ws.onmessage = (e) => { if (typeof e.data !== 'string') return; const m = JSON.parse(e.data); if (m.t === 'erro') errado(new Error(nome + ': ' + m.cod)); else { r.sala = m; certo(); } };
    });
  }, [url, codigo, nomes]);
  return {
    pronto: (nome) => p.evaluate((n) => { const { ws, sala } = rs[n]; sala.meus.forEach((x) => { const q = new Uint8Array(3 + 9600); q.set([1, x.frase, x.pedaco]); ws.send(q); }); ws.send('{"t":"pronto"}'); }, nome),
    cai: (nome) => p.evaluate((n) => rs[n].ws.close(), nome), fechar: () => p.close(),
  };
}

/* ---------- as fases, vistas de um aparelho ---------- */
async function gravarTudo(t, j, antesDoUltimo) {
  for (let d = await j.em('gravar'); ; d = await j.em('gravar', { i: d.i + 1 })) {
    if (!t.ok(await j.gravar(d.i % 3 === 1), `${j.nome}: gravação não saiu (${d.pedaco.txt})`)) throw new Error('sem gravação não dá para seguir');
    if (d.ultimo && antesDoUltimo) await antesDoUltimo();
    await j.acao('proximo'); if (d.ultimo) return;
  }
}
async function palpitar(j, textos, antesDoUltimo) {
  for (let i = 0; i < textos.length; i++) {
    await j.em('palpite', { i }); await j.p.fill('[data-form=palpite] input[name=palpite]', textos[i]);
    if (i === textos.length - 1 && antesDoUltimo) await antesDoUltimo();
    await j.acao('proximo');
  }
}
// quem não manda não tem o botão; quem manda tem
async function soQuemManda(t, js, acoes, onde) {
  await juntos(js, async (j) => {
    const manda = j.k === 0, d = await j.p.evaluate(() => window.__bb.d); t.ok(d.manda === manda && d.quemManda === js[0].nome && d.sala === true, `${onde}: ${j.nome} com manda=${d.manda}, quemManda=${d.quemManda}`);
    for (const a of acoes) { const n = await j.p.locator(`#palco [data-acao=${a}]`).count(); t.ok(manda ? n === 1 : n === 0, `${onde}: ${j.nome} ${n ? 'vê' : 'não vê'} o botão "${a}"`); }
    if (!manda) await j.mostra([js[0].nome], `${onde}, quem manda`);
  });
}
const palpiteDe = (k, texto) => { const w = texto.split(' '); return [texto, w.slice(0, Math.ceil(w.length / 2)).join(' '), 'pato azul nada', texto.toUpperCase(), w.slice(-2).join(' '), '', w.reverse().join(' '), 'a o na'][k]; };

/* partida inteira. o = { tema, modo, n, voltas }: voltas recarrega um aparelho no meio de duas fases */
async function partida(t, { tema, modo, n, voltas }) {
  const { ok } = t, NOMES = TODOS.slice(0, n), t0 = Date.now(), { js, codigo } = await montar(t, { tema, modo }, NOMES), dono = js[0], outro = js[n - 1];
  const volta = async (tela, parte) => { if (!voltas) return; await outro.recarregar(); await outro.em(tela, parte); ok((await retrato(outro)).eu === outro.k, `${outro.nome} voltou em outro lugar`); };

  /* --- sala --- */
  await juntos(js, async (j) => { await j.mostra(NOMES, 'sala'); ok((await retrato(j)).eu === j.k, `${j.nome} sentou no lugar errado`); ok(new URL(j.p.url()).pathname === '/' + codigo, `endereço de ${j.nome}: ${new URL(j.p.url()).pathname}`); });
  await soQuemManda(t, js, ['comecar'], 'sala');
  for (const j of js) ok(await j.p.locator('#palco [data-tira]').count() === (j.k ? 0 : n - 1), `sala: botões de tirar de ${j.nome}`);
  await dono.acao('comecar');

  const total = new Array(n).fill(0), todos = [];
  for (let rodada = 0; rodada < RODADAS; rodada++) {
    const R = `rodada ${rodada + 1}`;
    /* --- todos gravam ao mesmo tempo; na primeira rodada o último segura, para conferir a espera --- */
    await juntos(js, (j) => j.em('gravar', { i: 0 }));
    const meus = await juntos(js, async (j) => (await retrato(j)).meus), segura = rodada === 0;
    ok(meus.every((m) => m.length === meus[0].length && m.every((x) => x.txt && x.tom)), `${R}: pedaços por pessoa ${meus.map((m) => m.length)}`);
    const espera = juntos(js.slice(0, -1), async (j) => { if (segura) await j.em('aguarde', { motivo: 'gravar' }, 90000); });
    await juntos(js, (j) => gravarTudo(t, j, segura && j === outro ? async () => {
      await espera; await dono.p.waitForFunction((q) => window.__bb.d.jogadores.filter((x) => x.pronto).length === q, n - 1, { timeout: 8000 });
      const d = await dono.em('aguarde'); ok(d.jogadores.length === n && d.jogadores.every((x) => x.on && x.pronto === (x.nome !== outro.nome)), 'aguarde: ' + JSON.stringify(d.jogadores));
      await soQuemManda(t, js.slice(0, -1), ['seguir'], 'aguarde');
    } : null));

    // o texto inteiro, montado com o que cada aparelho sabia: nenhum sozinho tem como chegar nele
    const pecas = []; meus.forEach((m, k) => m.forEach((x) => { (pecas[x.frase] = pecas[x.frase] || [])[x.pedaco] = { txt: x.txt, tom: x.tom, dono: k }; }));
    const textos = pecas.map((f) => TEXTOS.find((x) => chapado(x) === chapado(f.map((q) => q.txt).join('')))); todos.push(...textos);
    ok(textos.length === n && textos.every(Boolean), `${R}: os pedaços não formam frases do banco`);

    /* --- às cegas, juntos --- */
    const htmls = js.map(() => []), olha = () => juntos(js, async (j) => htmls[j.k].push(chapado(await j.p.evaluate(() => document.querySelector('#palco').innerHTML))));
    let frases, durs;
    for (let f = 0; f < n; f++) {
      const ds = await juntos(js, (j) => j.em('fita', { rodada, frase: f, cego: true }));
      ok(ds.every((d) => d.texto === null && d.palpites === null && d.pedacos.every((x) => x.txt === null)), `${R} frase ${f + 1}: às cegas a pele recebeu o texto`);
      ok(ds.every((d) => d.pedacos.every((x, k) => x.jogador.nome === NOMES[pecas[f][k].dono] && x.tom === pecas[f][k].tom)), `${R} frase ${f + 1}: quem fala ou tom errado`);
      ok(new Set(ds.map((d) => d.dur)).size === 1 && ds[0].dur > 0.5, `${R} frase ${f + 1}: durações ${ds.map((d) => d.dur)}`);
      if (f === 0) {
        frases = (await retrato(dono)).frases; const conf = Regras.conferir({ p: pecas[0].length, frases: frases.map((x) => ({ fora: x.fora, donos: x.pedacos.map((q) => q.dono) })) }, n); ok(!conf.length, `${R}: distribuição: ${conf}`);
        ok(frases.every((x) => x.pedacos.every((q) => q.tem)), `${R}: faltou pedaço`);
        await juntos(js, (j) => j.p.waitForFunction(([r, q]) => Jogo.rede.fitas.filter((x) => x.rodada === r).length === q, [rodada, n], { timeout: 15000 })); // as outras fitas chegam enquanto a primeira toca
        durs = await juntos(js, (j) => j.p.evaluate((r) => Jogo.rede.fitas.filter((x) => x.rodada === r).map((x) => [x.frase, x.dur, Math.sqrt(x.amostras.reduce((s, v) => s + v * v, 0) / x.amostras.length)]).sort((a, b) => a[0] - b[0]), rodada));
        ok(durs.every((x) => JSON.stringify(x) === JSON.stringify(durs[0])) && durs[0].length === n && durs[0].every((x) => x[2] > 0.02), `${R}: fitas emendadas diferentes ou mudas: ${JSON.stringify(durs)}`);
        await soQuemManda(t, js, ['denovo', 'proxima'], 'fita às cegas');
        if (rodada === 0) {
          await juntos(js, (j) => j.fase('pergunta')); await dono.acao('denovo'); await juntos(js, (j) => j.fase('tocando'));
        }
      }
      if (f === 1 && rodada === 0) await volta('fita', { rodada, frase: 1, cego: true });
      await olha(); await dono.acao('proxima');
    }

    /* --- todos palpitam ao mesmo tempo --- */
    await juntos(js, (j) => j.em('palpite', { i: 0 })); if (rodada === 1) await volta('palpite', { i: 0 });
    for (const j of js) ok((await j.p.evaluate(() => window.__bb.d.deFora)) === (frases[0].fora === j.k), `${R}: "vale 2x" de ${j.nome}`);
    await olha();
    const fim = juntos(js.slice(0, -1), (j) => j.em('aguarde', { motivo: 'palpite' }));
    await juntos(js, (j) => palpitar(j, textos.map((x) => palpiteDe(j.k, x)), j === outro ? async () => { await fim; await olha(); } : null));

    /* --- revelação: antes dela ninguém recebeu o texto, nem na tela, nem nos dados, nem pela rede --- */
    const ganho = new Array(n).fill(0);
    for (let f = 0; f < n; f++) {
      const ds = await juntos(js, (j) => j.em('fita', { rodada, frase: f, cego: false }));
      const fora = frases[f].fora, esp = js.map((j) => Regras.pontuar(textos[f], palpiteDe(j.k, textos[f])).certas * (fora === j.k ? 2 : 1)); esp.forEach((v, k) => { ganho[k] += v; });
      ds.forEach((d, k) => {
        ok(d.texto === textos[f] && d.pedacos.every((x, q) => x.txt === pecas[f][q].txt), `${R} frase ${f + 1}: texto revelado errado para ${NOMES[k]}`);
        ok(d.palpites.length === n && d.palpites.every((x) => { const q = NOMES.indexOf(x.jogador.nome); return x.pts === esp[q] && x.mult === (fora === q ? 2 : 1); }), `${R} frase ${f + 1}: pontos ${JSON.stringify(d.palpites.map((x) => [x.jogador.nome, x.pts, x.mult]))}, esperava ${esp}`);
      });
      if (f === 0) {
        await soQuemManda(t, js, ['denovo', 'proxima'], 'fita revelada');
        await juntos(js, (j) => j.fase('fim')); await juntos(js, (j) => j.mostra([textos[0], ...NOMES, ...esp], `${R}, fita revelada`));
        if (rodada === 0) { // qualquer um baixa, mesmo sem mandar
          const [arq] = await Promise.all([outro.p.waitForEvent('download'), outro.acao('baixar')]), buf = fs.readFileSync(await arq.path()), seg = (buf.length - 44) / 2 / buf.readUInt32LE(24);
          ok(/^boca-a-boca-.*\.wav$/.test(arq.suggestedFilename()) && buf.slice(0, 4).toString() === 'RIFF' && Math.abs(seg - durs[0][0][1]) < 0.02, `WAV baixado: ${arq.suggestedFilename()}, ${seg} s`);
        }
      }
      await dono.acao('proxima');
    }
    for (const j of js) {
      const rede = j.quadros.filter((q) => q.t === 'sala' && q.rodada === rodada && ['gravar', 'noar', 'palpite'].includes(q.fase)), hist = await j.p.evaluate((r) => window.__bb.hist.filter((x) => !(x.tela === 'fita' && !x.d.cego && x.d.rodada === r) && !['placar', 'voto', 'final'].includes(x.tela)), rodada);
      ok(rede.length > 3 && rede.every((q) => !q.fitas && (q.frases || []).every((f) => !f.texto && !f.palpites && f.pedacos.every((x) => !x.txt))), `${R}: a rede mandou texto para ${j.nome} antes da hora`);
      const cru = chapado(JSON.stringify(rede)), dados = chapado(JSON.stringify(hist));
      textos.forEach((x) => ok(!cru.includes(chapado(x)) && !dados.includes(chapado(x)), `${R}: "${x}" chegou a ${j.nome} antes da revelação`));
      const alheios = pecas.flat().filter((x) => x.dono !== j.k).map((x) => chapado(x.txt)).filter((x) => x.length >= 6);
      const vazou = [...textos.map(chapado), ...alheios].filter((x) => htmls[j.k].some((h) => h.includes(x)) || alheios.includes(x) && cru.includes(x)); ok(!vazou.length, `${R}: ${j.nome} tinha na tela ou na rede: ${vazou}`);
    }

    /* --- placar igual em todos --- */
    ganho.forEach((g, k) => { total[k] += g; });
    const pl = await juntos(js, (j) => j.em('placar', { rodada })), limpo = (d) => JSON.stringify(d.linhas);
    ok(pl.every((d) => limpo(d) === limpo(pl[0])), `${R}: placar diferente entre aparelhos`);
    pl[0].linhas.forEach((l, i) => { const k = NOMES.indexOf(l.jogador.nome); ok(l.pontos === total[k] && l.ganho === ganho[k] && (!i || pl[0].linhas[i - 1].pontos >= l.pontos), `${R}: placar de ${l.jogador.nome}: ${l.pontos} (+${l.ganho}), esperava ${total[k]} (+${ganho[k]})`); });
    await soQuemManda(t, js, ['seguir'], 'placar'); await juntos(js, (j) => j.mostra([...NOMES, ...total], `${R}, placar`));
    console.log(`  ${R}: ${pl[0].linhas.map((l) => `${l.jogador.nome} ${l.pontos} (+${l.ganho})`).join(', ')}`);
    await dono.acao('seguir');
  }

  /* --- voto: o dono na terceira fita, os outros na segunda --- */
  await juntos(js, async (j) => {
    const d = await j.em('voto'); ok(d.fitas.length === RODADAS * n && d.fitas.every((f, i) => f.i === i && f.texto === todos[i]), `voto de ${j.nome}: lista errada`);
    ok(await j.p.locator('#palco [data-acao=votar]').isDisabled(), 'Votar liberado sem escolha');
    await j.toque(`#palco [data-fita="${j.k ? 1 : 2}"]`); await j.acao('votar');
  });
  const max = Math.max(...total), ganhou = NOMES.filter((_, k) => total[k] === max);
  await juntos(js, async (j) => {
    const d = await j.em('final'), a = d.fitas[0];
    ok(d.campeoes.map((x) => x.nome).sort().join() === ganhou.slice().sort().join() && d.pontos === max && d.empate === ganhou.length > 1, `final de ${j.nome}: ${JSON.stringify(d.campeoes)}`);
    ok(a.i === 1 && a.melhor && a.votos === n - 1 && a.texto === todos[1] && d.fitas.length === RODADAS * n, `final de ${j.nome}: mais engraçada ${JSON.stringify(a)}`);
    ok(voltas && j === outro || d.fitas.every((f) => f.tem), `final de ${j.nome}: faltam áudios`); await j.mostra([...ganhou, max, todos[1]], 'final');
  });
  await soQuemManda(t, js, ['denovo'], 'final');
  const [arq] = await Promise.all([js[1].p.waitForEvent('download'), js[1].toque('#palco [data-baixa="1"]')]); ok(/^boca-a-boca-.*\.wav$/.test(arq.suggestedFilename()), 'nome do arquivo no fim');

  /* --- sair apaga tudo --- */
  await juntos(js, async (j) => {
    await j.acao('apagar'); const d = await j.em('inicio'), r = await j.p.evaluate(() => ({ fitas: Jogo.rede.fitas.length, retrato: Jogo.rede.retrato, ligado: Jogo.rede.ligado, mic: Som.micAberto(), sala: localStorage.getItem('bb-sala'), onde: location.pathname }));
    ok(d.aviso === 'Áudios apagados.' && !r.fitas && !r.retrato && !r.ligado && !r.mic && !r.sala && r.onde === '/', `sair não limpou (${j.nome}): ${JSON.stringify([d.aviso, r])}`); await j.fechar();
  });
  console.log(`  fim: ganhou ${ganhou.join(' e ')} (${max}), mais engraçada "${todos[1]}" | ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}

module.exports = { MIC, retrato, juntos, enviar, criar, convidar, montar, robos, gravarTudo, palpitar, partida };
