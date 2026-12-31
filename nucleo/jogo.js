/* Boca a Boca: o palco e o modo de um celular só (passando de mão em mão). As salas de verdade ficam em nucleo/salas.js,
   que usa as mesmas telas daqui. Não há HTML nem classe de tema: cada tela é desenhada pela pele (temas/CONTRATO.md). */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const rnd = Math.random;
  const embaralha = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(rnd() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; } return a; };
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));

  const RODADAS = 3, MAXJ = 8, MINJ = 3, DUR = 2.2;
  const TONS = Object.keys(Voz.TONS).filter((t) => t !== 'normal');
  const PITCH = [215, 118, 190, 140, 245, 165, 105, 230];
  const DEMO = ['Bia', 'Caio', 'Duda', 'Léo'];

  /* ---------- estado da partida ---------- */
  const E = { lug: new Array(MAXJ).fill(null), jog: [], rodada: 0, frases: [], todas: [], pontos: [], ganho: [], votos: [], ordem: [],
    fase: 'inicio', demo: false, auto: false, falsa: false };
  const jogador = (nome, k) => ({ nome, k, pitch: PITCH[k] });
  const cara = (p) => p && { nome: p.nome, k: p.k }; // o que a pele recebe de um jogador
  const J = (j) => cara(E.jog[j]);
  const palco = $('#palco'), barra = $('#demo');
  let vez = 0, tela = null, relogios = [], tocando = null, pulando = false, trava = null;

  /* ---------- tema e modo ---------- */
  const Peles = window.Peles = window.Peles || {}, MODOS = ['claro', 'escuro'];
  const url = new URLSearchParams(location.search), sistema = window.matchMedia('(prefers-color-scheme: dark)');
  /* forma do palco: em pé (celular) ou deitado (computador). A mesma consulta está em nucleo/base.css. */
  const deitado = window.matchMedia('(min-width:900px) and (min-aspect-ratio:5/4)'), forma = () => { document.body.dataset.forma = deitado.matches ? 'largo' : 'alto'; };
  forma(); deitado.addEventListener('change', forma);
  const visita = { tema: url.get('tema'), modo: url.get('modo') }; // vale só para esta visita, na frente do que está gravado
  const lido = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const grava = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sem armazenamento */ } };
  const temaAtual = () => [visita.tema, lido('bb-tema')].find((id) => id && Object.prototype.hasOwnProperty.call(Peles, id)) || 'radio';
  const modoAtual = () => [visita.modo, lido('bb-modo')].find((m) => MODOS.includes(m)) || (sistema.matches ? 'escuro' : 'claro');
  function vestir() {
    const tema = temaAtual(), modo = modoAtual(), m = $('meta[name=theme-color]');
    document.body.dataset.tema = tema; document.body.dataset.modo = modo;
    if (m) m.content = Peles[tema].fundo[modo];
  }
  // troca pela primeira tela: grava, veste e monta de novo, sem perder o que estava sendo escrito
  function trocar(qual, valor) {
    const campos = $$('input[name]', palco).map((c) => [c.name, c.value]);
    visita[qual] = valor; grava('bb-' + qual, valor); vestir();
    if (palco.dataset.tela === 'inicio') telaInicio(Object.assign({}, inicioAtual, { aviso: null })); else telaSala();
    campos.forEach(([nome, v]) => { const c = $(`input[name=${nome}]`, palco); if (c) c.value = v; });
    const b = $(`[data-${qual}-id="${valor}"]`, palco); if (b) b.focus({ preventScroll: true });
  }
  sistema.addEventListener('change', () => { vestir(); if (tela) aperta(tela.r, 'data-modo-id', modoAtual()); });
  const vestido = () => ({ tema: temaAtual(), modo: modoAtual(), temas: Object.keys(Peles).map((id) => ({ id, nome: Peles[id].nome })) });

  /* ---------- telas ---------- */
  const GANCHOS = { acao: 'data-acao', tira: 'data-tira', temaId: 'data-tema-id', modoId: 'data-modo-id', fita: 'data-fita', toca: 'data-toca', baixa: 'data-baixa' };
  const SELETOR = Object.values(GANCHOS).map((a) => `[${a}]`).join(',');
  const aperta = (r, attr, valor) => $$(`[${attr}]`, r).forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute(attr) === String(valor))));
  const trancar = (r, sel, sim) => $$(sel, r).forEach((b) => { b.disabled = sim; });

  /* mostrar(nome, d, acoes, s) -> { r, s, passo, diz }
     acoes: { <data-acao>: fn } e, para os outros ganchos, { tira|temaId|modoId|fita|toca|baixa: fn(valor) }; formulários em 'form:<nome>'.
     passo(dt, t) roda antes do quadro() da pele e deixa o estado vivo "s" em dia; diz(metodo, ...) chama a visão, se ela tiver o método. */
  function mostrar(nome, d, acoes, s) {
    vez++; relogios.forEach(clearTimeout); relogios = [];
    calar();
    if (tela) tela.diz('sair');
    tela = null;
    const r = document.createElement('div'); r.className = `jg jg-${nome}`;
    palco.textContent = ''; palco.appendChild(r); palco.dataset.tela = nome;
    if (d.manda === undefined) d.manda = true; // num celular só, quem está com ele manda
    const visao = (Peles[temaAtual()].telas[nome] || Reserva[nome])(r, d) || {};
    r.addEventListener('click', (ev) => {
      const el = ev.target.closest(SELETOR); if (!el || el.disabled) return;
      const g = Object.keys(GANCHOS).find((k) => k in el.dataset), v = el.dataset[g], fn = acoes[g === 'acao' ? v : g];
      if (fn) fn(g === 'temaId' || g === 'modoId' ? v : g === 'acao' ? undefined : Number(v));
    });
    r.addEventListener('submit', (ev) => { ev.preventDefault(); const fn = acoes['form:' + ev.target.dataset.form]; if (fn) fn(); });
    tela = { r, s: s || {}, passo: null, diz: (m, ...a) => { if (visao[m]) visao[m](...a); } };
    return tela;
  }
  const depoisDe = (ms, fn) => { const v = vez; relogios.push(setTimeout(() => { if (v === vez) fn(); }, ms)); };
  const auto = (ms, fn) => { if (E.auto) depoisDe(ms, fn); };
  const uma = (fn) => { let foi = false; return function () { if (foi) return; foi = true; return fn.apply(this, arguments); }; };
  const tocar = (buffer, aoFim) => { calar(); const t = Som.tocar(buffer, () => { if (tocando === t) tocando = null; if (aoFim) aoFim(); }); tocando = t; return t; };
  function calar() { if (tocando) { tocando.parar(); tocando = null; } }
  function barraDemo() { barra.hidden = !E.demo; }
  async function trancarTela() { try { if (navigator.wakeLock && (!trava || trava.released)) trava = await navigator.wakeLock.request('screen'); } catch (e) { /* sem trava de tela */ } }
  function soltarTela() { try { if (trava) trava.release(); } catch (e) { /* já solta */ } trava = null; }

  document.addEventListener('visibilitychange', () => { if (!document.hidden && trava) trancarTela(); }); // o navegador solta a trava ao esconder a página
  document.addEventListener('pointerdown', () => { if (Som.ctx) Som.ligar(); }, true); // página recarregada: o som espera o primeiro toque

  // voz de mentira para um pedaço (demonstração ou jogo sem microfone)
  async function falar(p, pitch) {
    const v = await Voz.render(p.txt, p.tom, { pitch }, { antes: 0.2 + rnd() * 0.3, depois: 0.25 });
    return { buffer: v.buffer, bruto: v.buffer.getChannelData(0).slice(), sr: v.buffer.sampleRate, dur: v.dur, env: Voz.envelope(v.buffer) };
  }
  async function gravarFalso(p) { const v = await falar(p, E.jog[p.dono].pitch), a = Som.aparar(v.bruto, v.sr); return { amostras: a.vazio ? v.bruto : a.amostras, sr: v.sr }; }
  // palpite de mentira: a frase com algumas palavras trocadas
  function chute(f) {
    const troca = ['pato', 'sofá', 'ontem', 'queijo', 'meia', 'dragão', 'lá', 'azul', 'tia', 'nada'], acerto = 0.35 + rnd() * 0.55;
    return f.texto.toLowerCase().split(' ').map((w) => (rnd() < acerto ? w : troca[Math.floor(rnd() * troca.length)])).join(' ');
  }

  /* ---------- INÍCIO ---------- */
  let inicioAtual = {};
  // o = { codigo, nome, aviso }; codigo só quando a pessoa foi convidada pelo endereço
  function telaInicio(o) {
    E.fase = 'inicio'; E.demo = E.auto = E.falsa = false; barraDemo(); soltarTela();
    inicioAtual = o = Object.assign({ codigo: null, nome: lido('bb-nome') || '', aviso: null, pediu: false }, o); // pediu: abriu o campo do código
    const d = Object.assign({ codigo: o.codigo, nome: o.nome, aviso: o.aviso }, vestido());
    const campo = (n) => $(`form[data-form=sala] input[name=${n}]`, t.r);
    const t = mostrar('inicio', d, {
      'form:sala'() {
        if (ocupado) return;
        const nome = campo('nome').value.trim().replace(/\s+/g, ' '), escrito = (campo('codigo') && campo('codigo').value.trim()) || o.codigo || '', codigo = Salas.arruma(escrito);
        if (!nome) { t.diz('erro', 'Escreva seu nome'); return campo('nome').focus(); }
        if (escrito && !codigo) return t.diz('erro', Salas.ERROS.sala_inexistente);
        grava('bb-nome', nome); Som.ligar(); poe(true);
        Salas.entrar(codigo, nome, (texto) => { if (tela !== t) return telaInicio({ aviso: texto }); poe(false); t.diz('erro', texto); });
      },
      'com-codigo'() { o.pediu = true; t.diz('codigo', true); if (campo('codigo')) campo('codigo').focus(); },
      'sem-codigo'() { if (ocupado || o.codigo) return; o.pediu = false; if (campo('codigo')) campo('codigo').value = ''; t.diz('codigo', false); },
      local() { Salas.larga(); telaSala(); }, demo() { Salas.larga(); iniciar({ demo: true }); },
      temaId: (id) => { if (!ocupado) trocar('tema', id); }, modoId: (m) => { if (!ocupado) trocar('modo', m); },
    });
    let ocupado = false;
    const poe = (sim) => { ocupado = sim; trancar(t.r, 'form[data-form=sala] button:not([type=button])', sim); t.diz('ocupado', sim); };
    if (o.pediu) t.diz('codigo', true);
    aperta(t.r, 'data-tema-id', d.tema); aperta(t.r, 'data-modo-id', d.modo);
  }

  /* ---------- SALA de um celular só ---------- */
  function telaSala(aviso) {
    E.fase = 'sala'; E.demo = E.auto = false; barraDemo();
    const d = { codigo: null, link: null, min: MINJ, max: MAXJ, lugares: E.lug.map(cara), aviso: aviso || null };
    Object.assign(d, vestido());
    const conta = () => {
      const n = E.lug.filter(Boolean).length; t.diz('conta', n);
      trancar(t.r, '[data-acao=comecar]', n < MINJ); trancar(t.r, 'form[data-form=entrar] button:not([type=button])', n >= MAXJ);
    };
    const t = mostrar('sala', d, {
      'form:entrar'() {
        const campo = $('input[name=nome]', t.r), nome = campo.value.trim().replace(/\s+/g, ' '), k = E.lug.indexOf(null);
        if (!nome || k < 0) return;
        E.lug[k] = jogador(nome, k); t.diz('senta', k, cara(E.lug[k]), true); conta(); campo.value = '';
      },
      tira(k) { if (!E.lug[k]) return; E.lug[k] = null; t.diz('sai', k); conta(); },
      comecar: () => iniciar({}), demo: () => iniciar({ demo: true }), voltar: () => telaInicio(),
      temaId: (id) => trocar('tema', id), modoId: (m) => trocar('modo', m),
    });
    E.lug.forEach((p, k) => { if (p) t.diz('senta', k, cara(p), false); }); conta();
    aperta(t.r, 'data-tema-id', d.tema); aperta(t.r, 'data-modo-id', d.modo);
  }

  function iniciar(o) {
    Som.ligar();
    if (!Frases.CURTAS.length) { // ainda chegando (ou não chegaram)
      const v = vez; return Frases.pronto.then((ok) => { if (v !== vez) return; if (ok) iniciar(o); else if (E.fase === 'sala') telaSala('Sem ligação'); else telaInicio({ aviso: 'Sem ligação' }); });
    }
    E.demo = !!o.demo; E.auto = !!o.demo; E.falsa = !!(o.demo || o.falsa);
    E.jog = o.demo ? DEMO.map((nome, k) => jogador(nome, k)) : E.lug.filter(Boolean);
    if (!E.falsa && !Som.podeMic()) return semMic('seguro');
    const n = E.jog.length;
    E.banco = Frases.sortear(n, RODADAS, rnd); E.rodada = 0; E.pontos = new Array(n).fill(0); E.todas = []; E.votos = [];
    trancarTela(); barraDemo(); novaRodada();
  }

  function telaSemMic(motivo, falsa, voltar) {
    const texto = { seguro: 'O navegador só libera o microfone em endereço https ou localhost.', negado: 'A permissão do microfone foi negada neste navegador.', erro: 'Não consegui abrir o microfone deste aparelho.' }[motivo];
    mostrar('semmic', { motivo, texto }, { falsa, voltar });
  }
  const motivoMic = (err) => (err && (err.name === 'NotAllowedError' || err.name === 'SecurityError') ? 'negado' : 'erro');
  const semMic = (motivo, retomar) => telaSemMic(motivo, () => { E.falsa = true; if (retomar) retomar(); else iniciar({ falsa: true }); }, () => encerrar());

  /* ---------- rodada ---------- */
  function novaRodada() {
    const n = E.jog.length, dist = Regras.distribuir(n, rnd), textos = E.banco[E.rodada];
    E.dist = dist; E.ganho = new Array(n).fill(0); E.pontuada = E.somada = false;
    E.frases = dist.frases.map((d, f) => {
      const tons = embaralha(TONS);
      return { n: f, rodada: E.rodada, texto: textos[f].texto, fora: d.fora, palpites: [], res: [], montagem: null,
        pedacos: textos[f].pedacos.map((txt, k) => ({ txt, tom: tons[k % tons.length], dono: d.donos[k], audio: null })) };
    });
    E.ordem = E.jog.map((_, i) => (i + E.rodada) % n);
    faseGravar(0);
  }

  // "passe o celular para Fulano": esconde o que estava na tela até a pessoa certa pegar
  function passe(j, motivo, depois) {
    const segue = uma(depois);
    mostrar('passe', { jogador: J(j), motivo }, { peguei: segue });
    auto(1000, segue);
  }
  // tela para quando o celular volta para o meio da roda
  function junto(motivo, botao, depois) {
    const segue = uma(depois);
    mostrar('junto', { jogadores: E.jog.map(cara), motivo, botao }, { junto: segue });
    auto(1100, segue);
  }

  /* ---------- GRAVAÇÃO ---------- */
  function faseGravar(i) {
    E.fase = 'gravar';
    if (i >= E.jog.length) return fecharGravacao();
    const j = E.ordem[i];
    passe(j, 'gravar', async () => {
      if (!E.falsa) {
        try { await Som.abrirMic(); } catch (err) { return semMic(motivoMic(err), () => faseGravar(i)); }
      }
      const pedacos = embaralha(E.frases.flatMap((f) => f.pedacos.filter((x) => x.dono === j)));
      telaGravar({ jogador: J(j), pitch: E.jog[j].pitch, pedacos, ja: 0, falsa: E.falsa }, () => faseGravar(i + 1));
    });
  }
  // o = { jogador, pitch, pedacos, ja: quantos já foram antes, falsa: voz de mentira, gravou(pedaco) }
  function telaGravar(o, depois) {
    const meus = o.pedacos, total = o.ja + meus.length;
    let k = 0;
    const um = () => {
      if (k >= meus.length) return depois();
      const pc = meus[k], s = { estado: 'pronto', amp: 0, resta: DUR };
      let ini = 0, dura = DUR, env = null;
      const poe = (e) => { s.estado = e; s.amp = 0; s.resta = e === 'feito' || e === 'vazio' ? 0 : DUR; t.r.dataset.estado = e; t.diz('estado', e); };
      const proximo = uma(() => { k++; um(); });
      async function gravar() {
        if (s.estado === 'gravando') { if (!o.falsa) Som.pararGravacao(); return; }
        if (s.estado === 'feito') return;
        const v = vez; let bruto, sr;
        ini = 0; poe('gravando');
        if (o.falsa) {
          const f = await falar(pc, o.pitch); if (v !== vez) return;
          bruto = f.bruto; sr = f.sr; env = f.env; dura = f.dur; ini = performance.now(); tocar(f.buffer);
          await espera(f.dur * 1000 + 60); env = null;
        } else {
          dura = DUR; ini = performance.now();
          bruto = await Som.gravar(DUR, (n) => { s.amp = n; }); sr = Som.ctx.sampleRate;
        }
        if (v !== vez) return;
        const a = Som.aparar(bruto, sr);
        if (a.vazio) { pc.audio = null; return poe('vazio'); }
        pc.audio = { amostras: a.amostras, sr }; pc.corte = { bruto: bruto.length / sr, limpo: a.amostras.length / sr };
        if (o.gravou) o.gravou(pc);
        poe('feito'); auto(420, proximo);
      }
      const t = mostrar('gravar', { sala: o.sala, jogador: o.jogador, pedaco: { txt: pc.txt, tom: pc.tom }, i: o.ja + k, total, dur: DUR, ultimo: k + 1 >= meus.length }, {
        rec: gravar, proximo: () => { if (s.estado === 'feito') proximo(); },
        ouvir() { if (pc.audio) tocar(Som.bufferDe(pc.audio)); },
        denovo() { if (s.estado !== 'feito') return; calar(); pc.audio = null; poe('pronto'); },
      }, s);
      t.passo = () => {
        if (s.estado !== 'gravando' || !ini) return;
        const x = (performance.now() - ini) / 1000;
        if (env) s.amp = Voz.nivel(env, x);
        s.resta = Math.max(0, dura - x);
      };
      poe('pronto'); auto(450, gravar);
    };
    um();
  }
  function fecharGravacao() {
    E.fase = 'noar'; Som.fecharMic();
    E.frases.forEach((f) => { f.montagem = Som.montar(f.pedacos.map((x) => x.audio)); });
    junto('noar', 'Pôr no ar', () => faseNoAr(0));
  }

  /* ---------- A FITA: a frase emendada tocando (às cegas e depois revelada) ---------- */
  function faseNoAr(f) { E.fase = 'noar'; telaFita(f, true, () => (f + 1 < E.frases.length ? faseNoAr(f + 1) : fasePalpites(0))); }
  function faseRevela(f) { E.fase = 'revela'; telaFita(f, false, () => (f + 1 < E.frases.length ? faseRevela(f + 1) : telaPlacar())); }
  // as palavras do palpite, cada uma marcada se valeu ponto
  function palpiteDe(f, j) {
    const res = f.res[j] || { txt: '', marc: [], pts: 0, mult: 1 }; let m = 0;
    const palavras = res.txt.split(/\s+/).filter(Boolean).map((txt) => { const n = Regras.limpar(txt).length; let ok = n > 0; for (let i = 0; i < n; i++) ok = res.marc[m++] && ok; return { txt, ok }; });
    return { jogador: J(j), palavras, pts: res.pts, mult: res.mult };
  }
  function telaFita(fi, cego, depois) {
    const f = E.frases[fi], m = f.montagem, n = E.frases.length, segue = uma(depois);
    const d = { rodada: E.rodada, frase: fi, total: n, cego, texto: cego ? null : f.texto, dur: m.dur,
      pedacos: f.pedacos.map((x, k) => ({ txt: cego ? null : x.txt, tom: x.tom, jogador: J(x.dono), ini: m.marcas[k].ini, fim: m.marcas[k].fim })),
      elenco: [...new Set(f.pedacos.map((x) => x.dono))].map(J), fora: f.fora == null ? null : J(f.fora),
      palpites: cego ? null : E.jog.map((_, j) => palpiteDe(f, j)), botao: botaoFita(fi, n, cego) };
    fita(d, m, { proxima: segue, baixar: () => baixar(f.texto, m), acabou: () => auto(cego ? 1000 : 2600, segue) });
  }
  const botaoFita = (i, n, cego) => (i + 1 < n ? 'próxima' : cego ? 'palpites' : 'placar');
  /* fita(d, m, o) -> { toca, refaz(d) }: a tela da fita tocando a montagem m. o = { denovo, proxima, baixar, acabou }
     refaz monta a tela de novo com outros dados sem parar o som (o dono da sala mudou no meio). */
  function fita(d, m, o) {
    const s = { fase: 'entrada', pos: 0, amp: 0, atual: -1 }; let som = null, t = null;
    const poe = (fase) => { s.fase = fase; t.r.dataset.fase = fase; t.diz('fase', fase); };
    const pedaco = (i) => { if (i === s.atual) return; s.atual = i; t.diz('pedaco', i); };
    const toca = () => { s.pos = s.amp = 0; pedaco(-1); poe('tocando'); som = tocar(m.buffer); };
    const acaba = () => { s.pos = m.dur; s.amp = 0; pedaco(-1); poe(d.cego ? 'pergunta' : 'fim'); if (o.acabou) o.acabou(); };
    function monta() {
      t = mostrar('fita', d, { denovo: o.denovo || toca, proxima: o.proxima, baixar: () => { if (!d.cego) o.baixar(); } }, s);
      t.passo = () => {
        if (s.fase !== 'tocando') return;
        const x = som.t();
        if (x >= m.dur + 0.15) return acaba();
        if (x < 0) return;
        let i = -1; for (let k = 0; k < m.marcas.length; k++) if (m.marcas[k].ini <= x) i = k;
        s.pos = x; s.amp = Voz.nivel(m.env, x); pedaco(i);
      };
      poe(s.fase); if (s.atual >= 0) t.diz('pedaco', s.atual);
      if (s.fase === 'entrada') depoisDe(750, () => { if (s.fase === 'entrada') toca(); });
    }
    monta();
    return { toca, refaz(novo) { d = novo; const tocava = tocando; tocando = null; monta(); tocando = tocava; } };
  }

  /* ---------- PALPITES ---------- */
  function fasePalpites(i) {
    E.fase = 'palpite';
    if (i >= E.jog.length) return abrirRevelacao();
    const j = E.ordem[i];
    const fitas = E.frases.map((f) => ({ m: f.montagem, deFora: f.fora === j }));
    passe(j, 'palpitar', () => telaPalpite({ jogador: J(j), fitas, guarda: (k, texto) => { E.frases[k].palpites[j] = texto; }, chute: (k) => chute(E.frases[k]) }, () => fasePalpites(i + 1)));
  }
  // o = { jogador, fitas: [{ m, deFora }], guarda(k, texto), chute(k) }
  function telaPalpite(o, depois) {
    const n = o.fitas.length; let k = 0;
    const um = () => {
      if (k >= n) return depois();
      const { m, deFora } = o.fitas[k], s = { tocando: false, amp: 0 }; let som = null;
      const poe = (sim) => { s.tocando = sim; s.amp = 0; $$('[data-acao=ouvir]', t.r).forEach((b) => b.setAttribute('aria-pressed', String(sim))); t.diz('tocando', sim); };
      const para = () => { calar(); som = null; poe(false); };
      const proximo = uma(() => { o.guarda(k, campo.value.trim()); k++; um(); });
      const t = mostrar('palpite', { sala: o.sala, jogador: o.jogador, i: k, total: n, deFora, ultimo: k + 1 >= n }, {
        ouvir() { if (som) return para(); poe(true); som = tocar(m.buffer, para); },
        proximo, 'form:palpite': () => campo.blur(),
      }, s);
      const campo = $('input[name=palpite]', t.r);
      t.passo = () => { s.amp = som ? Voz.nivel(m.env, som.t()) : 0; };
      poe(false);
      if (E.auto) { const alvo = o.chute(k); let c = 0; const digita = () => { c += 3; campo.value = alvo.slice(0, c); if (c < alvo.length) depoisDe(28, digita); else depoisDe(480, proximo); }; depoisDe(350, digita); }
    };
    um();
  }
  function pontuarRodada() {
    if (E.pontuada) return; E.pontuada = true;
    E.frases.forEach((f) => E.jog.forEach((_, j) => {
      const txt = f.palpites[j] || '', r = Regras.pontuar(f.texto, txt), mult = f.fora === j ? Regras.PESO_DE_FORA : 1;
      f.res[j] = { txt, marc: r.marcadas, certas: r.certas, mult, pts: r.certas * mult }; E.ganho[j] += r.certas * mult;
    }));
  }
  function abrirRevelacao() { E.fase = 'revela'; pontuarRodada(); junto('revelar', 'Revelar', () => faseRevela(0)); }

  /* ---------- PLACAR ---------- */
  const porPontos = () => E.jog.map((_, j) => j).sort((a, b) => E.pontos[b] - E.pontos[a]);
  function telaPlacar() {
    E.fase = 'placar'; pontuarRodada();
    if (!E.somada) { E.somada = true; E.ganho.forEach((g, j) => { E.pontos[j] += g; }); E.todas.push(...E.frases); }
    const fim = E.rodada + 1 >= RODADAS, segue = uma(depoisDoPlacar), max = Math.max(1, ...E.pontos);
    mostrar('placar', { rodada: E.rodada, rodadas: RODADAS, fim, botao: fim ? 'Votação' : 'Rodada ' + (E.rodada + 2),
      linhas: porPontos().map((j) => ({ jogador: J(j), pontos: E.pontos[j], ganho: E.ganho[j], frac: E.pontos[j] / max })) }, { seguir: segue });
    auto(2600, segue);
  }
  function depoisDoPlacar() { if (E.rodada + 1 < RODADAS) { E.rodada++; novaRodada(); } else faseVotos(0); }

  /* ---------- VOTO e FIM ---------- */
  // liga os botões de ouvir de uma lista de fitas: um toca por vez, tocar de novo para. montagem(i): nada se o aparelho não tem o áudio
  function ouvirFitas(montagem, diz) {
    let qual = -1;
    const poe = (i) => { qual = i; aperta(tela.r, 'data-toca', i); diz(i); };
    return (i) => { const m = montagem(i); if (!m) return; const era = qual === i; calar(); poe(era ? -1 : i); if (!era) tocar(m.buffer, () => poe(-1)); };
  }
  // prepara a lista recém-montada: nada tocando, e desligado o que não tem áudio
  function listaFitas(t, fitas) {
    aperta(t.r, 'data-toca', -1);
    fitas.forEach((f) => { if (!f.tem) trancar(t.r, `[data-toca="${f.i}"],[data-baixa="${f.i}"]`, true); });
  }
  const montagemDe = (i) => E.todas[i].montagem;
  function faseVotos(i) {
    E.fase = 'voto';
    if (i >= E.jog.length) return telaFinal();
    passe(i, 'votar', () => telaVoto({ jogador: J(i), fitas: E.todas.map((f, k) => ({ i: k, texto: f.texto, tem: true })), montagem: montagemDe }, (v) => { E.votos[i] = v; faseVotos(i + 1); }));
  }
  // o = { jogador, fitas: [{ i, texto, tem }], montagem(i) }
  function telaVoto(o, depois) {
    let escolha = -1;
    const escolhe = (i) => { escolha = i; aperta(t.r, 'data-fita', i); trancar(t.r, '[data-acao=votar]', false); t.diz('escolhe', i); };
    const vota = uma(() => depois(escolha));
    const t = mostrar('voto', { sala: o.sala, jogador: o.jogador, fitas: o.fitas }, {
      fita: escolhe, toca: ouvirFitas(o.montagem, (i) => t.diz('tocando', i)), votar() { if (escolha >= 0) vota(); },
    });
    aperta(t.r, 'data-fita', -1); listaFitas(t, o.fitas); trancar(t.r, '[data-acao=votar]', true);
    auto(500, () => { escolhe(Math.floor(rnd() * o.fitas.length)); depoisDe(500, vota); });
  }
  function baixar(texto, m) {
    if (!m) return;
    const a = document.createElement('a'), end = URL.createObjectURL(Som.wav(m));
    a.href = end; a.download = 'boca-a-boca-' + Regras.limpar(texto).join('-').slice(0, 48) + '.wav';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(end), 30000);
  }
  function telaFinal() {
    E.fase = 'final'; E.auto = false;
    const ordem = porPontos(), pontos = E.pontos[ordem[0]], topo = ordem.filter((j) => E.pontos[j] === pontos); // empate: todos os primeiros ganham
    const conta = E.todas.map(() => 0); E.votos.forEach((v) => { if (v >= 0 && v < conta.length) conta[v]++; });
    const melhor = conta.indexOf(Math.max(...conta)); E.melhor = melhor;
    const fitas = E.todas.map((f, i) => ({ i, texto: f.texto, melhor: i === melhor, votos: conta[i], tem: true })).sort((a, b) => b.melhor - a.melhor);
    final({ campeoes: topo.map(J), empate: topo.length > 1, pontos, resto: ordem.slice(topo.length).map((j) => ({ jogador: J(j), pontos: E.pontos[j] })), fitas }, montagemDe, { apagar: () => encerrar('Áudios apagados.') });
  }
  function final(d, montagem, acoes) {
    const t = mostrar('final', d, Object.assign({ toca: ouvirFitas(montagem, (i) => t.diz('tocando', i)), baixa: (i) => baixar(d.fitas.find((f) => f.i === i).texto, montagem(i)) }, acoes));
    listaFitas(t, d.fitas);
    return t;
  }
  // apaga todas as gravações da memória, fecha o microfone e volta para a sala (a demonstração volta para o início)
  function encerrar(aviso) {
    calar(); Som.fecharMic(); soltarTela();
    E.todas.concat(E.frases).forEach((f) => { f.montagem = null; f.pedacos.forEach((x) => { x.audio = null; }); });
    E.frases = []; E.todas = []; E.votos = []; E.banco = null;
    if (E.demo) telaInicio({ aviso }); else telaSala(aviso);
  }

  // demonstração: pula para a fase seguinte, completando o que faltar com voz e palpites de mentira
  async function pular() {
    if (pulando || !E.falsa) return; pulando = true;
    try {
      if (E.fase === 'gravar') {
        mostrar('espera', { texto: 'gravando o resto...' }, {});
        const v = vez;
        await Promise.all(E.frases.flatMap((f) => f.pedacos.filter((x) => !x.audio).map(async (x) => { x.audio = await gravarFalso(x); })));
        if (v === vez) fecharGravacao(); // saiu no meio: já está na sala
      } else if (E.fase === 'noar') fasePalpites(0);
      else if (E.fase === 'palpite') { E.frases.forEach((f) => E.jog.forEach((_, j) => { if (f.palpites[j] == null) f.palpites[j] = chute(f); })); E.fase = 'revela'; pontuarRodada(); faseRevela(0); }
      else if (E.fase === 'revela') telaPlacar();
      else if (E.fase === 'placar') depoisDoPlacar();
      else if (E.fase === 'voto') { E.jog.forEach((_, j) => { if (E.votos[j] == null) E.votos[j] = Math.floor(rnd() * E.todas.length); }); telaFinal(); }
    } finally { pulando = false; }
  }
  $('[data-acao=pular]', barra).addEventListener('click', pular);
  $('[data-acao=sairdemo]', barra).addEventListener('click', () => encerrar());

  /* ---------- partida ---------- */
  let ant = performance.now();
  function laco(agora) {
    const dt = Math.min(0.05, (agora - ant) / 1000), t = tela; ant = agora;
    if (t) { if (t.passo) t.passo(); if (t === tela) t.diz('quadro', dt, agora / 1000, t.s); }
    requestAnimationFrame(laco);
  }
  const Salas = window.Salas({ E, mostrar, depoisDe, embaralha, trancar, telaInicio, telaSemMic, motivoMic, telaGravar, fita, botaoFita, telaPalpite, telaVoto, final, baixar, trancarTela, grava, lido, PITCH, MINJ, MAXJ });
  window.Jogo = { E, pular, encerrar, iniciar, rede: Salas.rede };
  vestir(); Salas.chegada();
  requestAnimationFrame(laco);
})();
