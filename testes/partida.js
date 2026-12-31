/* Joga uma partida inteira pela tela, como uma pessoa, com o microfone de mentira do Chrome.
   Uso: node testes/partida.js [radio|bocao] [claro|escuro] [3 a 8] */
const fs = require('fs');
const { NOMES: TODOS, opcoes, chapado, rodar } = require('./comum.js');
const { tema, modo, n: N } = opcoes(), NOMES = TODOS.slice(0, N), RODADAS = 3;

// pontuação refeita aqui, sem usar o código do jogo
const semAcento = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const lim = (s) => semAcento(s.toLowerCase()).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
const pts = (frase, palpite) => { const bag = {}; lim(frase).forEach((w) => { bag[w] = (bag[w] || 0) + 1; }); let c = 0; lim(palpite).forEach((w) => { if (bag[w] > 0) { bag[w]--; c++; } }); return c; };
const palpiteDe = (j, texto) => { const w = texto.split(' '); return [texto, w.slice(0, Math.ceil(w.length / 2)).join(' '), 'pato azul nada', semAcento(texto.toUpperCase()), w.slice(-2).join(' ')][Math.min(j, 4)]; };
const semEspaco = (s) => s.replace(/ /g, '');

rodar(`partida ${tema} ${modo} de ${N}`, async ({ ok, abrir }) => {
  const jg = await abrir({ tema, modo, contexto: { permissions: ['microphone'] } }), { p } = jg;
  const baixa = async (seletor) => (await Promise.all([p.waitForEvent('download'), jg.toque(seletor)]))[0];
  const comecarLivre = () => p.evaluate(() => !document.querySelector('[data-acao=comecar]').disabled);

  /* --- sala --- */
  await jg.local(); await jg.sentar(NOMES.slice(0, 2)); ok(!await comecarLivre(), 'Começar liberado com 2 jogadores');
  await jg.sentar(NOMES.slice(2)); ok(await comecarLivre(), 'Começar deveria estar liberado');
  ok(await p.locator('[data-tira]').count() === N, 'jogadores sentados na sala');
  await jg.mostra(NOMES, 'sala');
  await jg.toque('[data-acao=comecar]');

  const total = new Array(N).fill(0);
  for (let rodada = 0; rodada < RODADAS; rodada++) {
    const R = `rodada ${rodada + 1}`;
    /* --- gravação --- */
    const vistos = {};
    for (let i = 0; i < N; i++) {
      const pa = await jg.chega('passe'), nome = pa.jogador.nome, j = NOMES.indexOf(nome), primeira = rodada === 0 && i === 0;
      ok(pa.motivo === 'gravar', `passe com motivo ${pa.motivo}`); ok(!vistos[j], `${nome} gravou duas vezes`); vistos[j] = [];
      if (rodada === 0) await jg.mostra([nome], 'passe');
      await jg.acao('peguei');
      for (let k = 0, de = 1; k < de; k++) {
        const g = await jg.chega('gravar'), txt = g.pedaco.txt; de = g.total; vistos[j].push(txt);
        ok(g.i === k && g.ultimo === (k === de - 1) && g.jogador.nome === nome, `gravar: contagem errada (${g.i}/${g.total}, ${g.jogador.nome})`);
        if (rodada === 0) await jg.mostra([txt], 'gravar');
        if (!ok(await jg.gravar(k % 3 === 1), `gravação não saiu (${nome}, ${txt})`)) throw new Error('sem gravação não dá para seguir');
        if (primeira && k === 0) {
          await jg.acao('ouvir'); await p.waitForTimeout(300); await jg.acao('denovo');
          await jg.estado('pronto'); ok(await jg.gravar(false), 'regravação não saiu');
        }
        await jg.acao('proximo');
      }
    }
    ok((await jg.chega('junto')).motivo === 'noar', 'junto antes de pôr no ar');
    const st = await p.evaluate(() => { const E = Jogo.E; return { p: E.dist.p, conf: Regras.conferir(E.dist, E.jog.length), mic: Som.micAberto(), sr: Som.ctx.sampleRate,
      frases: E.frases.map((f) => ({ texto: f.texto, fora: f.fora, dur: f.montagem.dur, marcas: f.montagem.marcas.length, rms: Math.sqrt(f.montagem.amostras.reduce((s, v) => s + v * v, 0) / f.montagem.amostras.length),
        pedacos: f.pedacos.map((x) => ({ txt: x.txt, dono: x.dono, tom: x.tom, bruto: x.corte.bruto, limpo: x.corte.limpo })) })) }; });

    // distribuição, conferida aqui de novo sem usar o código do jogo
    ok(st.conf.length === 0, 'conferir do jogo: ' + st.conf.join('; ')); ok(st.frases.length === N, 'frases diferente de jogadores');
    const conta = new Array(N).fill(0), fora = new Array(N).fill(0);
    st.frases.forEach((f, fi) => {
      ok(f.pedacos.length === st.p, `frase ${fi} com ${f.pedacos.length} pedaços`);
      ok(semEspaco(f.pedacos.map((x) => x.txt).join('')) === semEspaco(f.texto), `frase ${fi}: pedaços não remontam o texto`);
      f.pedacos.forEach((x, k) => {
        conta[x.dono]++; ok(!(k && f.pedacos[k - 1].dono === x.dono), `frase ${fi}: vizinhos com o mesmo dono`); ok(x.dono !== f.fora, `frase ${fi}: quem está de fora gravou`);
        ok(x.limpo > 0.05 && x.limpo <= x.bruto + 0.001, `corte estranho: ${x.limpo} de ${x.bruto}`);
      });
      const dentro = new Set(f.pedacos.map((x) => x.dono)).size;
      if (N >= 4) { fora[f.fora]++; ok(dentro === N - 1, `frase ${fi}: ${dentro} participantes`); } else ok(f.fora == null && dentro === N, `frase ${fi}: com 3 todos participam`);
      const soma = f.pedacos.reduce((s, x) => s + x.limpo + 0.06, 0);
      ok(Math.abs(f.dur - soma) < 0.05, `frase ${fi}: emenda com ${f.dur.toFixed(2)} s, esperava ${soma.toFixed(2)}`); ok(f.marcas === st.p && f.rms > 0.02, `frase ${fi}: emenda muda ou sem marcas`);
    });
    const cortes = st.frases.flatMap((f) => f.pedacos), med = (k) => cortes.reduce((s, x) => s + x[k], 0) / cortes.length;
    ok(med('limpo') < med('bruto') - 0.2, `silêncio não foi cortado: ${med('bruto').toFixed(2)} s para ${med('limpo').toFixed(2)} s`);
    ok(conta.every((c) => c === st.p), `cada um deveria gravar ${st.p}: ${conta}`);
    if (N >= 4) ok(fora.every((x) => x === 1), 'de fora: ' + fora);
    for (let j = 0; j < N; j++) { const meus = st.frases.flatMap((f) => f.pedacos.filter((x) => x.dono === j).map((x) => x.txt)).sort().join('|'); ok(meus === (vistos[j] || []).slice().sort().join('|'), `${NOMES[j]} viu pedaços que não eram dele`); }
    ok(st.mic === false, 'microfone deveria fechar depois da gravação');
    console.log(`  ${R}: ${N} frases x ${st.p} pedaços | gravação média ${med('bruto').toFixed(2)} s, ${med('limpo').toFixed(2)} s depois do corte`);
    await jg.acao('junto');

    /* --- no ar, às cegas --- */
    for (let f = 0; f < N; f++) {
      const d = await jg.chega('fita'), fr = st.frases[f];
      ok(d.cego === true && d.rodada === rodada && d.frase === f && d.total === N, `${R}: fita às cegas ${f + 1} fora de ordem`);
      ok(d.texto === null && d.palpites === null && d.pedacos.every((x) => x.txt === null), `${R} frase ${f + 1}: às cegas a pele recebeu o texto`);
      ok(d.pedacos.every((x, k) => x.jogador.nome === NOMES[fr.pedacos[k].dono] && x.tom === fr.pedacos[k].tom && x.fim > x.ini), `${R} frase ${f + 1}: quem fala, tom ou tempo errado`);
      ok((d.fora ? NOMES.indexOf(d.fora.nome) : null) === (fr.fora == null ? null : fr.fora), `${R} frase ${f + 1}: "de fora" errado`);
      if (f === 0) await jg.fase('tocando');
      const html = chapado(await p.evaluate(() => document.querySelector('#palco').innerHTML));
      const vazou = [fr.texto, ...fr.pedacos.map((x) => x.txt)].map(chapado).filter((x) => x.length >= 6 && html.includes(x));
      ok(!vazou.length, `${R} frase ${f + 1}: às cegas está na tela: ${vazou}`); ok(!await p.locator('#palco [data-acao=baixar]').count(), 'às cegas tem botão de baixar');
      if (f === 0) { await jg.fase('pergunta'); if (rodada === 0) { await jg.acao('denovo'); await jg.fase('tocando'); await jg.fase('pergunta'); } }
      await jg.acao('proxima');
    }

    /* --- palpites --- */
    for (let i = 0; i < N; i++) {
      const pa = await jg.chega('passe'), j = NOMES.indexOf(pa.jogador.nome); ok(pa.motivo === 'palpitar', `passe com motivo ${pa.motivo}`); await jg.acao('peguei');
      for (let f = 0; f < N; f++) {
        const d = await jg.chega('palpite');
        ok(d.i === f && d.total === N && d.ultimo === (f === N - 1) && d.jogador.nome === NOMES[j], 'palpite: contagem ou jogador errado');
        ok(d.deFora === (st.frases[f].fora === j), 'aviso de "vale 2x" errado');
        if (rodada === 0 && i === 0 && f === 0) { await jg.acao('ouvir'); await p.waitForTimeout(500); await jg.acao('ouvir'); }
        await p.fill('[data-form=palpite] input[name=palpite]', palpiteDe(j, st.frases[f].texto));
        await jg.acao('proximo');
      }
    }
    ok((await jg.chega('junto')).motivo === 'revelar', 'junto antes de revelar'); await jg.acao('junto');

    /* --- revelação e pontos --- */
    const ganho = new Array(N).fill(0);
    for (let f = 0; f < N; f++) {
      const d = await jg.chega('fita'), fr = st.frases[f];
      ok(d.cego === false && d.frase === f && d.texto === fr.texto && d.pedacos.every((x, k) => x.txt === fr.pedacos[k].txt), `${R} frase ${f + 1}: revelada com dados errados`);
      for (let j = 0; j < N; j++) {
        const x = d.palpites.find((q) => q.jogador.nome === NOMES[j]) || {}, mult = fr.fora === j ? 2 : 1, esp = pts(fr.texto, palpiteDe(j, fr.texto)) * mult; ganho[j] += esp;
        ok(x.pts === esp && x.mult === mult, `${R} frase ${f + 1}: ${NOMES[j]} com ${x.pts} (x${x.mult}), esperava ${esp} (x${mult})`);
        ok(x.palavras && x.palavras.map((w) => w.txt).join(' ') === palpiteDe(j, fr.texto) && x.palavras.filter((w) => w.ok).length * mult === esp, `${R} frase ${f + 1}: palavras marcadas de ${NOMES[j]}`);
      }
      if (f === 0) { await jg.fase('fim'); await jg.mostra([fr.texto, ...NOMES, ...d.palpites.map((x) => x.pts)], `${R}, fita revelada`); }
      if (rodada === 0 && f === 0) {
        const arq = await baixa('#palco [data-acao=baixar]'), buf = fs.readFileSync(await arq.path());
        ok(buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WAVE' && buf.readUInt32LE(24) === st.sr && Math.abs((buf.length - 44) / 2 / st.sr - fr.dur) < 0.01, 'WAV baixado estranho');
      }
      await jg.acao('proxima');
    }

    /* --- placar --- */
    const pl = await jg.chega('placar'); ganho.forEach((g, j) => { total[j] += g; });
    ok(pl.linhas.length === N && pl.rodada === rodada && pl.fim === (rodada === RODADAS - 1), 'placar: linhas, rodada ou fim');
    pl.linhas.forEach((l, k) => {
      const j = NOMES.indexOf(l.jogador.nome); ok(l.pontos === total[j] && l.ganho === ganho[j], `placar de ${l.jogador.nome}: ${l.pontos} (+${l.ganho}), esperava ${total[j]} (+${ganho[j]})`);
      ok(!k || pl.linhas[k - 1].pontos >= l.pontos, 'placar fora de ordem'); ok(l.frac >= 0 && l.frac <= 1, 'frac fora de 0 a 1');
    });
    await jg.mostra([...NOMES, ...total], `${R}, placar`);
    console.log(`  placar: ${pl.linhas.map((l) => `${l.jogador.nome} ${l.pontos} (+${l.ganho})`).join(', ')}`);
    await jg.acao('seguir');
  }

  /* --- voto e fim: o primeiro vota na terceira fita, os outros na segunda --- */
  for (let i = 0; i < N; i++) {
    ok((await jg.chega('passe')).motivo === 'votar', 'passe do voto'); await jg.acao('peguei');
    const d = await jg.chega('voto');
    ok(d.fitas.length === RODADAS * N && await p.locator('#palco [data-fita]').count() === RODADAS * N, 'lista de voto incompleta');
    ok(await p.locator('#palco [data-acao=votar]').isDisabled(), 'Votar liberado sem escolha');
    if (i === 0) { await jg.toque('#palco [data-toca="1"]'); await p.waitForTimeout(500); }
    await jg.toque(`#palco [data-fita="${i === 0 ? 2 : 1}"]`); await jg.acao('votar');
  }
  const fim = await jg.chega('final'), max = Math.max(...total), ganhou = NOMES.filter((_, j) => total[j] === max);
  ok(fim.campeoes.map((x) => x.nome).sort().join() === ganhou.slice().sort().join() && fim.empate === ganhou.length > 1 && fim.pontos === max, 'campeão errado: ' + JSON.stringify(fim.campeoes));
  ok(fim.resto.length === N - ganhou.length && fim.resto.every((x) => x.pontos === total[NOMES.indexOf(x.jogador.nome)]), 'resto do placar final');
  const segunda = await p.evaluate(() => Jogo.E.todas[1].texto), a = fim.fitas[0];
  ok(a.i === 1 && a.texto === segunda && a.melhor && a.votos === N - 1 && fim.fitas.filter((f) => f.melhor).length === 1, 'mais engraçada errada: ' + JSON.stringify(a));
  ok(fim.fitas.length === RODADAS * N && await p.locator('#palco [data-toca]').count() === RODADAS * N, 'faltam fitas no fim');
  await jg.mostra([...ganhou, max, segunda], 'final');
  await jg.toque('#palco [data-toca="1"]'); await p.waitForTimeout(300);
  const arq = await baixa('#palco [data-baixa="3"]'); ok(/^boca-a-boca-.*\.wav$/.test(arq.suggestedFilename()), 'nome do arquivo: ' + arq.suggestedFilename());

  /* --- apagar --- */
  await p.evaluate(() => { window.__fitas = Jogo.E.todas.slice(); });
  await jg.acao('apagar'); const sala = await jg.chega('sala');
  const limpo = await p.evaluate(() => ({ todas: Jogo.E.todas.length, frases: Jogo.E.frases.length, mic: Som.micAberto(), gente: document.querySelectorAll('[data-tira]').length,
    audio: window.__fitas.filter((f) => f.montagem || f.pedacos.some((x) => x.audio)).length }));
  ok(limpo.todas === 0 && limpo.frases === 0 && !limpo.mic && limpo.audio === 0 && /apagados/.test(sala.aviso || '') && limpo.gente === N, 'fim não limpou: ' + JSON.stringify([limpo, sala.aviso]));
  if (sala.aviso) await jg.mostra([sala.aviso], 'sala depois do fim');
  console.log(`  fim: ganhou ${ganhou.join(' e ')} (${max}), mais engraçada "${a.texto}" (${a.votos} votos), áudios apagados`);
  await jg.fechar();
});
