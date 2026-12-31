/* Roteiro da vitrine da pele Rádio (amostra.html). Fica em arquivo próprio porque o servidor não aceita script dentro da página. */
(function () {
  'use strict';
  const q = new URLSearchParams(location.search), num = (c, p) => Number(q.get(c) || p);
  const nomeTela = q.get('tela') || 'inicio', n = Math.max(3, Math.min(8, num('n', 5))), cego = q.get('cego') === '1', parado = q.get('parado') === '1';
  document.body.dataset.modo = q.get('modo') || (matchMedia('(prefers-color-scheme: light)').matches ? 'claro' : 'escuro');

  const deitado = matchMedia('(min-width:900px) and (min-aspect-ratio:5/4)'), forma = () => { document.body.dataset.forma = deitado.matches ? 'largo' : 'alto'; }; // como no núcleo
  forma(); deitado.addEventListener('change', forma);

  const jog = ['Bia', 'Caio', 'Duda', 'Léo', 'Maluzinha', 'Nico', 'Rafaelzão', 'Tetê'].slice(0, n).map((nome, k) => ({ nome, k }));
  const TONS = ['sussurrando', 'bravo', 'cantando ópera', 'narrador de futebol', 'robô', 'chorando', 'com sono', 'fofoqueiro', 'vilão de novela'];
  const FITAS = n > 5
    ? ['a minha a|vó de bi|quíni sur|fou num t|sunami de |feijão com lin|guiça', 'o pin|guim do escri|tório pe|diu piz|za de aba|caxi pro |chefe', 'meu ca|chorro to|ca sanfo|na no |banheiro do vi|zinho toda |noite']
    : ['o ja|caré ven|deu pas|tel na lua', 'o pin|guim pe|diu pizza de aba|caxi', 'a gira|fa es|pirrou con|fete na missa'];
  const texto = FITAS[0].replace(/\|/g, ''), cortes = FITAS[0].split('|');
  let t0 = 0;
  const pedacos = cortes.map((txt, i) => { const ini = t0, dur = 1.3 + (i % 3) * 0.35; t0 += dur; return { txt: cego ? null : txt.trim(), tom: q.get('tom') || TONS[i % 9], jogador: jog[i % (n - 1)], ini, fim: t0 - 0.1 }; });
  const dur = t0, elenco = [...new Set(pedacos.map((p) => p.jogador))];
  const palavras = (s, erra) => s.split(' ').map((txt, i) => ((i + erra) % 3 && erra ? { txt: ['pato', 'sofá', 'ontem', 'queijo'][i % 4], ok: false } : { txt, ok: true }));
  const palpites = jog.map((jogador, i) => { const p = i === 2 ? [] : palavras(texto, q.has('certos') ? 0 : i), mult = i === n - 1 ? 2 : 1; return { jogador, palavras: p, mult, pts: p.filter((w) => w.ok).length * mult }; });
  const fitas = Array.from({ length: n * 3 }, (_, i) => ({ i, texto: FITAS[i % 3].replace(/\|/g, ''), melhor: i === 0, tem: !(q.has('sem') && i % 2), votos: i ? 0 : 3 }));
  const voz = (t) => Math.max(0, Math.min(1, Math.abs(Math.sin(t * 9.5)) * (0.65 + 0.35 * Math.sin(t * 2.7)))); // volume de mentira

  // ?rede=1: cada um no seu celular, sendo o dono; ?rede=convidado: quem não manda. &eu= é o próprio lugar e &caiu= quem está sem ligação
  const rede = q.get('rede') || (nomeTela === 'aguarde' ? '1' : null), manda = rede !== 'convidado', eu = Number(q.get('eu') ?? (manda ? 0 : 1)), caiu = Number(q.get('caiu') ?? -1);
  const ligado = (j) => (rede ? { ...j, on: j.k !== caiu } : j), prontos = (x) => jog.map((j) => ({ ...ligado(j), pronto: j.k !== caiu && (j.k === eu || j.k < x) }));

  const DADOS = {
    inicio: { codigo: q.get('codigo'), nome: q.get('nome') || '', aviso: q.get('aviso'), tema: 'radio', modo: document.body.dataset.modo, temas: [{ id: 'radio', nome: 'Rádio' }, { id: 'bocao', nome: 'Bocão' }] },
    aguarde: { motivo: q.get('motivo') || 'gravar', jogadores: prontos(num('prontos', Math.ceil(n / 2))) },
    sala: { codigo: rede ? 'PATO-482' : null, link: rede ? 'bocaaboca.rascunhos.app/PATO-482' : null, min: 3, max: 8, lugares: Array.from({ length: 8 }, (_, k) => jog[k] || null), aviso: q.get('aviso') },
    semmic: { motivo: 'negado', texto: 'A permissão do microfone foi negada neste navegador.' },
    passe: { jogador: jog[num('k', n > 6 ? 6 : 1)], motivo: 'gravar' },
    junto: { jogadores: jog, motivo: 'noar', botao: 'Pôr no ar' },
    gravar: { jogador: jog[num('k', 2)], pedaco: { txt: q.get('txt') || (n > 5 ? 'feijão com lin' : 'deu pas'), tom: q.get('tom') || 'cantando ópera' }, i: 1, total: n - 1, dur: 2.2, ultimo: false },
    fita: { rodada: 0, frase: 1, total: n, cego, texto: cego ? null : texto, pedacos, dur, elenco, fora: jog[n - 1], palpites: cego ? null : palpites, botao: 'próxima' },
    palpite: { jogador: jog[n - 1], i: 1, total: n, deFora: true, ultimo: false },
    placar: { rodada: 0, rodadas: 3, fim: false, botao: 'Rodada 2', linhas: jog.map((jogador, i) => ({ jogador, pontos: 104 - i * 13, ganho: 31 - i * 4, frac: (104 - i * 13) / 104 })) },
    voto: { jogador: jog[4 % n], fitas },
    final: { campeoes: q.has('empate') ? jog.slice(0, num('empate', 2)) : [jog[num('k', 0)]], empate: q.has('empate'), pontos: 104, resto: jog.slice(q.has('empate') ? num('empate', 2) : 1).map((jogador, i) => ({ jogador, pontos: 90 - i * 9 })), fitas },
    espera: { texto: 'gravando o resto...' },
  };

  const d = { ...DADOS[nomeTela], manda, quemManda: jog[0].nome, ...(rede ? { sala: true, eu } : {}) };

  const palco = document.getElementById('palco'), r = document.createElement('div');
  r.className = 'jg jg-' + nomeTela; palco.dataset.tela = nomeTela; palco.appendChild(r);
  const v = window.Peles.radio.telas[nomeTela](r, d) || {}, s = {};
  const espera = (ms) => new Promise((f) => setTimeout(f, ms));
  const chama = (m, ...a) => { if (v[m]) v[m](...a); };
  let ini = 0;
  const estado = (e) => { s.estado = r.dataset.estado = e; ini = performance.now(); chama('estado', e); };
  const fase = (f) => { s.fase = r.dataset.fase = f; s.atual = -1; ini = performance.now(); chama('fase', f); };
  const aperta = (sel, i) => r.querySelectorAll(sel).forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.toca || b.dataset.fita) === i));

  const ROTEIRO = {
    async inicio() {
      r.querySelectorAll('[data-tema-id],[data-modo-id]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.temaId === d.tema || b.dataset.modoId === d.modo));
      if (q.has('com')) chama('codigo', true);
      if (q.has('ocupado')) chama('ocupado', true);
      r.addEventListener('click', (ev) => { if (ev.target.closest('[data-acao=com-codigo]')) chama('codigo', true); if (ev.target.closest('[data-acao=sem-codigo]')) { r.querySelector('[name=codigo]').value = ''; chama('codigo', false); } });
      r.addEventListener('submit', async (ev) => { ev.preventDefault(); chama('ocupado', true); await espera(1500); chama('ocupado', false); chama('erro', 'Essa sala não existe'); });
    },
    async aguarde() { for (let x = num('prontos', Math.ceil(n / 2)); !parado; x = x >= n ? 0 : x + 1) { chama('atualiza', prontos(x)); await espera(1500); } },
    async sala() {
      const cta = r.querySelector('[data-acao=comecar]'), conta = (k) => { chama('conta', k); if (cta) cta.disabled = k < 3; };
      jog.forEach((j) => chama('senta', j.k, ligado(j), false)); conta(n);
      while (!parado && n < 8) { await espera(2500); chama('senta', n, { nome: 'Tetê', k: n }, true); conta(n + 1); await espera(2500); chama('sai', n); conta(n); }
    },
    async gravar() {
      const so = q.get('estado');
      if (so) { estado(so); while (so === 'gravando') { await espera(2200); estado(so); } return; }
      for (;;) { estado('pronto'); await espera(1500); estado('gravando'); await espera(2200); estado('feito'); await espera(2200); estado('vazio'); await espera(1500); }
    },
    async fita() {
      const so = q.get('fase');
      if (so && so !== 'tocando') return fase(so);
      for (;;) { fase('entrada'); await espera(750); fase('tocando'); await espera(dur * 1000 + 150); fase(cego ? 'pergunta' : 'fim'); await espera(4000); }
    },
    async palpite() { for (;;) { s.tocando = false; chama('tocando', false); await espera(1500); s.tocando = true; ini = performance.now(); chama('tocando', true); await espera(4000); } },
    async voto() { const cta = r.querySelector('[data-acao=votar]'); cta.disabled = true; if (!parado) await espera(1200); chama('escolhe', 1); aperta('[data-fita]', 1); cta.disabled = false; chama('tocando', 2); aperta('[data-toca]', 2); },
  };
  if (ROTEIRO[nomeTela]) ROTEIRO[nomeTela]();

  let ant = performance.now();
  (function laco(agora) {
    const dt = Math.max(0, Math.min(0.05, (agora - ant) / 1000)), t = Math.max(0, (agora - ini) / 1000); ant = agora;
    s.amp = 0;
    if (nomeTela === 'gravar') { s.resta = Math.max(0, 2.2 - t); if (s.estado === 'gravando') s.amp = voz(t); }
    if (nomeTela === 'palpite' && s.tocando) s.amp = voz(t);
    if (nomeTela === 'fita' && s.fase === 'tocando') {
      s.pos = Math.min(dur, t); s.amp = voz(t);
      const i = pedacos.findLastIndex((p) => p.ini <= t); if (i !== s.atual) { s.atual = i; chama('pedaco', i); }
    }
    chama('quadro', dt, agora / 1000, s);
    requestAnimationFrame(laco);
  })(ant);
})();
