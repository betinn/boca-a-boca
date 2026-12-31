/* Pele do tema RÁDIO: um estúdio com microfones de rosto, rolos de fita, VU e placa "no ar". Contrato em temas/CONTRATO.md e temas/CONTRATO-SALAS.md. */
(function () {
  'use strict';
  const $ = (s, r) => r.querySelector(s), $$ = (s, r) => [...r.querySelectorAll(s)];
  const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rnd = Math.random, PX = 14; // PX: largura, em em, de cada segundo de fita
  const seg = (t) => '0:0' + Math.max(0, t).toFixed(1).replace('.', ',');
  const cor = (j) => `var(--j${j.k})`;
  const parado = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- peças desenhadas ---------- */
  const ACESS = {
    fone: `<path d="M15 30a25 25 0 0 1 50 0" class="ro-s" stroke-width="4"/><rect class="ro" x="10" y="26" width="10" height="18" rx="4.5"/><rect class="ro" x="60" y="26" width="10" height="18" rx="4.5"/>`,
    bigode: `<path d="M40 54c-4-4-12-3-14 2c5 2 10 1 14-2c4 3 9 4 14 2c-2-5-10-6-14-2z" class="ro"/>`,
    laco: '<path d="M40 5l-10-7v14zM40 5l10-7v14z" class="la"/><circle cx="40" cy="5" r="3" class="ro"/>',
    oculos: `<circle class="len" cx="31.5" cy="50" r="6.2" stroke-width="2"/><circle class="len" cx="48.5" cy="50" r="6.2" stroke-width="2"/><path class="ro-s" d="M37.7 50h4.6" stroke-width="2"/>`,
    bone: `<path class="ro" d="M21 23a19 19 0 0 1 38 0z"/><path class="ro-s" d="M55 22h17" stroke-width="4.5" stroke-linecap="round"/>`,
    coroa: '<path class="la" d="M26 9l2-12 7 7 5-9 5 9 7-7 2 12z"/>',
    antena: '<path class="ro-s" d="M40 7v-10" stroke-width="2.6"/><circle class="la" cx="40" cy="-6" r="4"/>',
    topete: '<path class="ro" d="M27 11c1-11 15-16 22-7c-6-2-10 0-12 5c-3-2-7-1-10 2z"/>',
  };
  const VISUAL = ['fone', 'bigode', 'laco', 'oculos', 'bone', 'coroa', 'antena', 'topete'];
  const mic = (j) => { const a = VISUAL[j.k]; return `<svg class="mic" viewBox="0 0 80 112" aria-hidden="true">
    <ellipse class="pe" cx="40" cy="106" rx="19" ry="4.5"/><rect class="pe" x="38" y="80" width="4" height="26"/>
    <path class="pe-s" d="M16 50v8a24 24 0 0 0 48 0v-8" stroke-width="4" stroke-linecap="round"/>
    <g class="mic-c"><rect x="20" y="6" width="40" height="64" rx="20" style="fill:${cor(j)}"/>
      <path class="ro-s" d="M26 15h28M23 21h34M21.5 27h37M21 33h38" stroke-width="2.2" opacity=".42" stroke-linecap="round"/>
      <rect class="ro" x="20" y="38" width="40" height="4"/>
      <path d="M26 14c-2 4-3 9-3 15" stroke="#fff" stroke-width="3" opacity=".4" fill="none" stroke-linecap="round"/>
      ${a === 'oculos' ? ACESS.oculos : ''}
      <circle class="ro" cx="32" cy="50" r="2.8"/><circle class="ro" cx="48" cy="50" r="2.8"/>
      <ellipse class="mic-b ro" cx="40" cy="60" rx="6" ry="5.5"/>
      ${a !== 'oculos' ? ACESS[a] : ''}</g></svg>`; };
  const rolo = () => `<svg class="rolo" viewBox="-50 -50 100 100" aria-hidden="true"><circle class="rb" r="48"/><circle class="rf" r="43"/><circle class="rf2" r="43" fill="none" stroke-width="2" stroke-dasharray="3 5"/>
    <g class="gira"><circle class="rm" r="27"/><circle class="ru" cy="-15" r="7"/><circle class="ru" cy="-15" r="7" transform="rotate(120)"/><circle class="ru" cy="-15" r="7" transform="rotate(240)"/><circle class="ru" r="4.5"/></g></svg>`;
  const vu = () => {
    let tr = '';
    for (let a = -50; a <= 50; a += 12.5) { const r = a * Math.PI / 180, s = Math.sin(r), c = Math.cos(r); tr += `<path d="M${(60 + 46 * s).toFixed(1)} ${(62 - 46 * c).toFixed(1)}L${(60 + 39 * s).toFixed(1)} ${(62 - 39 * c).toFixed(1)}" class="${a > 20 ? 'vr' : 'vt'}" stroke-width="1.6"/>`; }
    return `<svg class="vu" viewBox="0 0 120 72" aria-hidden="true"><rect class="vf" width="120" height="72" rx="9"/><rect class="vt" x="1.5" y="1.5" width="117" height="69" rx="7.5" stroke-width="3"/>
      <path class="vt" d="M24.8 32.4A46 46 0 0 1 75.7 18.8" stroke-width="2"/><path class="vr" d="M75.7 18.8A46 46 0 0 1 95.2 32.4" stroke-width="4"/>${tr}
      <text x="22" y="62" font-family="Space Mono,monospace" font-weight="700" font-size="11" class="vx">VU</text>
      <path class="agulha vt" d="M60 62L60 13" stroke-width="2.2" stroke-linecap="round"/><circle class="vx" cx="60" cy="62" r="5.5"/></svg>`;
  };
  // onda gravada na fita: só aparece no computador. O desenho sai do lugar do pedaço, então é o mesmo a cada vez
  const onda = (k, w) => {
    const n = Math.max(5, Math.round(w / 0.62)); let p = '', x = 17 + k * 131;
    for (let i = 0; i < n; i++) { x = (x * 73 + 41) % 1009; const a = Math.sin(Math.PI * (i + 0.5) / n) ** 0.6 * (0.25 + 0.75 * Math.abs(Math.sin(i * 0.55 + k * 2))) * (0.55 + 0.45 * x / 1009) * 46 + 2; p += `M${i * 10 + 2} ${(50 - a).toFixed(1)}h6v${(a * 2).toFixed(1)}h-6z`; }
    return `<svg class="ra-onda so-largo" viewBox="0 0 ${n * 10} 100" preserveAspectRatio="none" aria-hidden="true"><path d="${p}"/></svg>`;
  };
  const EQ = '<span class="ra-eq"><i></i><i></i><i></i><i></i></span>';
  const SOL = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.6" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1l2.1-2.1M17 7l2.1-2.1" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
  const LUA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.6A8.6 8.6 0 0 1 9.4 4a8.6 8.6 0 1 0 10.6 10.6z" fill="currentColor"/></svg>';
  const mesa = (extra) => `<div class="ra-mesa">${rolo()}<div class="ra-meio">${vu()}${extra || ''}</div>${rolo()}</div>`;
  // agulha do VU com mola
  const agulha = (el) => { const o = { x: 0, v: 0, alvo: 0 }; o.passo = (dt) => { o.v += ((o.alvo - o.x) * 190 - o.v * 15) * dt; o.x += o.v * dt; el.style.transform = `rotate(${(-50 + Math.max(-0.05, Math.min(1.08, o.x)) * 100).toFixed(1)}deg)`; }; return o; };
  // mexe um microfone: inclinação em graus e boca aberta de 0 a 1
  const mexe = (svg, inc, boca) => { svg.style.setProperty('--inc', (parado.matches ? 0 : inc).toFixed(2)); svg.style.setProperty('--ab', boca.toFixed(3)); };
  // jeito de cada tom: inclinação, pulo e tamanho do microfone enquanto fala
  const EXPR = {
    'sussurrando': () => ({ inc: -9, pulo: 0, esc: 0.84 }),
    'bravo': (a) => ({ inc: (rnd() - 0.5) * 16 * a, pulo: (rnd() - 0.5) * 0.5 * a, esc: 1.04 }),
    'cantando ópera': (a, t) => ({ inc: Math.sin(t * 4.2) * 10, pulo: -a * 0.3, esc: 1 }),
    'narrador de futebol': (a, t) => ({ inc: Math.sin(t * 13) * 4 * a, pulo: -a * 1.3, esc: 1.08 }),
    'robô': (a, t) => ({ inc: Math.round(Math.sin(t * 9)) * 9, pulo: 0, esc: 1 }),
    'chorando': (a, t) => ({ inc: -7 + Math.sin(t * 16) * 2, pulo: a * 0.3, esc: 0.94 }),
    'com sono': (a, t) => ({ inc: 12 + Math.sin(t * 1.6) * 4, pulo: 0.3, esc: 0.95 }),
    'fofoqueiro': (a, t) => ({ inc: Math.sin(t * 10) * 9, pulo: -a * 0.2, esc: 1 }),
    'vilão de novela': (a, t) => ({ inc: -6, pulo: -a * 0.2, esc: 1.07 }),
  };
  const PADRAO = (a, t) => ({ inc: Math.sin(t * 7) * 5 * a, pulo: -a * 0.4, esc: 1 });

  // quem não manda na sala vê, no lugar do botão de avançar, quem está segurando a tela
  const espe = (d) => `<p class="ra-esp"><i></i><span>esperando <b>${esc(d.quemManda || 'o dono')}</b></span></p>`;
  const manda = (d) => d.manda !== false; // sem o campo: um celular só
  // o código da sala é a frequência: cada código para o ponteiro sempre no mesmo lugar do dial
  const sintonia = (cod) => { let n = 7; for (const c of String(cod).toUpperCase()) n = (n * 31 + c.charCodeAt(0)) % 9973; return 8 + (n % 84) + '%'; };
  const longo = (j) => (j.nome.length > 7 ? ' lg' : ''); // etiqueta mais justa para nome comprido
  const NUMS = '<div class="ra-num"><span>88</span><span>92</span><span>96</span><span>100</span><span>104</span><span>108</span></div>';
  const seletor = (d) => `<div class="jg-troca"><span role="group" aria-label="Tema">${d.temas.map((t) => `<button type="button" data-tema-id="${esc(t.id)}">${esc(t.nome)}</button>`).join('')}</span>
          <span role="group" aria-label="Modo"><button type="button" class="ic" data-modo-id="claro" aria-label="claro">${SOL}</button><button type="button" class="ic" data-modo-id="escuro" aria-label="escuro">${LUA}</button></span></div>`;

  /* ---------- telas ---------- */
  const CORO = [4, 1, 0, 3, 2];
  function inicio(r, d) {
    r.innerHTML = `
      <form class="ra-ini" data-form="sala">
        <div class="ra-painel"><h1 class="ra-logo">${EQ}Boca a Boca</h1>
          <div class="ra-dial">${NUMS}<input name="codigo" maxlength="9" placeholder="código" value="${esc(d.codigo || '')}" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="go" aria-label="Código da sala" hidden><b class="ra-cod" hidden>${esc(d.codigo || '')}</b><i class="ra-pont"></i></div><i class="ra-giro so-largo" aria-hidden="true"></i></div>
        <div class="ra-cabine"><div class="ra-alto"></div><div class="ra-coro">${CORO.map((k) => `<span>${mic({ k })}</span>`).join('')}</div>
          <p class="ra-placa ra-recado" role="status" hidden><i></i><span></span></p></div>
        <input class="ra-nome" name="nome" maxlength="9" placeholder="nome" value="${esc(d.nome || '')}" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="go" aria-label="Nome">
        <button class="ra-cta" type="submit"><i></i><span></span></button>
        <button class="jg-sec" type="button" data-acao="com-codigo">Entrar com código</button><button class="jg-sec" type="button" data-acao="sem-codigo">Criar sala</button>
      </form>
      <div class="ra-extra"><button type="button" class="jg-sec" data-acao="local">Um celular só</button><button type="button" class="jg-sec" data-acao="demo">Demonstração</button></div>
      ${seletor(d)}`;
    const campo = $('[name=codigo]', r), dial = $('.ra-dial', r), pont = $('.ra-pont', r), cta = $('.ra-cta', r), com = $('[data-acao=com-codigo]', r), sem = $('[data-acao=sem-codigo]', r);
    const placa = $('.ra-recado', r), cab = $('.ra-cabine', r), coro = $$('.ra-coro .mic', r), abs = coro.map(() => 0);
    let aviso = d.aviso || '', ocup = false, vez = 0, resta = 1.2;
    const recado = () => { const x = ocup ? 'ligando' : aviso; placa.hidden = !x; $('span', placa).textContent = x; };
    let lido = ''; const sintoniza = () => { if (campo.value === lido) return; lido = campo.value; pont.style.left = lido.trim() ? sintonia(lido.trim()) : ''; };
    // convite: o código aparece escrito, sem campo
    const codigo = (sim) => {
      const fixo = sim && !!d.codigo; if (!sim && !campo.hidden) { aviso = ''; recado(); }
      campo.hidden = !sim || fixo; campo.required = sim && !fixo; $('.ra-cod', dial).hidden = !fixo; dial.classList.toggle('cod', sim); $('.ra-num', dial).hidden = sim;
      com.hidden = sim; sem.hidden = !sim || !!d.codigo; // convidado só entra
      $('span', cta).textContent = sim ? 'Entrar' : 'Criar sala';
    };
    codigo(!!d.codigo); recado();
    return {
      codigo,
      ocupado(sim) { ocup = sim; if (sim) aviso = ''; cta.disabled = sim; recado(); },
      erro(texto) { aviso = texto || ''; recado(); },
      // o coro passa a fala adiante, de boca em boca
      quadro(dt, t) {
        sintoniza(); // o ponteiro acompanha o que se digita (ou o que o jogo repõe ao trocar de tema)
        resta -= dt; if (resta <= -0.35) { vez = (vez + 1) % coro.length; resta = 0.9 + rnd() * 0.7; }
        coro.forEach((m, k) => {
          const fala = k === vez && resta > 0, alvo = fala ? 0.35 + 0.65 * Math.abs(Math.sin(t * 9.5)) : 0;
          abs[k] += (alvo - abs[k]) * Math.min(1, dt * 14);
          mexe(m, fala ? 7 + Math.sin(t * 7) * 3 : Math.sin(t * 1.8 + k) * 2, abs[k]);
        });
        cab.style.setProperty('--c', `var(--j${CORO[vez]})`); cab.style.setProperty('--amp', parado.matches ? 0 : abs[vez].toFixed(3));
      },
    };
  }

  function aguarde(r, d) {
    r.innerHTML = `
      <header class="ra-topo"><span class="ra-dymo">${{ gravar: 'gravação', palpite: 'palpites', voto: 'votação' }[d.motivo] || ''}</span><span class="ra-dymo cl"></span></header>
      <h2 class="jg-tit"></h2>
      <div class="ra-estudio ra-lista"></div>
      ${mesa()}
      ${manda(d) ? '<div class="jg-ctrl on"><button type="button" data-acao="seguir">Seguir sem esperar</button></div>' : espe(d)}`;
    const lista = $('.ra-lista', r), cont = $('.ra-topo .cl', r), tit = $('.jg-tit', r), ag = agulha($('.agulha', r)), vivos = new Map();
    const monta = (js) => {
      vivos.clear(); lista.textContent = ''; lista.dataset.col = js.length > 6 ? 4 : js.length === 4 ? 2 : 3;
      js.forEach((j) => {
        const el = h(`<div class="ra-lugar cheio" style="--c:${cor(j)}"><i class="ra-on"></i>${j.k === d.eu ? '<span class="ra-voce">você</span>' : ''}${mic(j)}<span class="ra-dymo${longo(j)}">${esc(j.nome)}</span><b class="ra-sit"></b></div>`);
        lista.appendChild(el); vivos.set(j.k, { el, svg: $('.mic', el), sit: '', k: j.k });
      });
    };
    const atualiza = (js) => {
      if (js.length !== vivos.size || js.some((j) => !vivos.has(j.k))) monta(js);
      js.forEach((j) => {
        const b = vivos.get(j.k), sit = j.pronto ? 'pronto' : j.on === false ? 'caiu' : 'falta';
        b.el.classList.toggle('fora', j.on === false);
        if (sit === b.sit) return;
        b.el.classList.toggle('salta', sit === 'pronto' && !!b.sit); b.sit = b.el.dataset.sit = sit; $('.ra-sit', b.el).textContent = sit;
      });
      const n = js.filter((j) => j.pronto).length, f = js.length - n;
      cont.textContent = `${n}/${js.length}`; tit.textContent = f > 1 ? `Faltam ${f}` : f ? 'Falta 1' : 'Todos prontos'; ag.alvo = js.length ? n / js.length : 0;
    };
    atualiza(d.jogadores);
    return {
      atualiza,
      // quem falta continua falando; quem terminou fica de boca fechada
      quadro(dt, t) { ag.passo(dt); vivos.forEach((b) => { const f = b.sit === 'falta'; mexe(b.svg, f ? Math.sin(t * 3 + b.k) * 6 : 0, f ? Math.max(0, Math.sin(t * (6 + b.k * 0.4)) * Math.sin(t * 1.7 + b.k)) : 0); }); },
    };
  }

  function sala(r, d) {
    const minha = (k) => d.sala && k === d.eu;
    r.innerHTML = `
      <div class="ra-painel"><h1 class="ra-logo">${EQ}Boca a Boca</h1>
        ${d.sala ? `<div class="ra-dial cod"><b class="ra-cod">${esc(d.codigo)}</b><i class="ra-pont" style="left:${sintonia(d.codigo)}"></i></div>` : `<div class="ra-dial">${NUMS}<i class="ra-pont"></i></div>`}
        ${d.link ? `<button class="ra-freq" type="button" data-acao="copiar"><i class="ra-lamp"></i><span>${esc(d.link)}</span><b>copiar</b></button>` : ''}
      </div>
      <div class="ra-rot"><span>locutores (${d.min} a ${d.max})</span><span><b>0</b>/${d.max}</span></div>
      <div class="ra-estudio">${d.lugares.map(() => '<div class="ra-lugar"></div>').join('')}</div>
      ${d.sala ? '' : '<form class="jg-entrar" data-form="entrar"><input name="nome" maxlength="9" placeholder="nome" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done" aria-label="Nome do locutor"><button type="submit">entrar</button></form>'}
      ${manda(d) ? '<button class="ra-cta" type="button" data-acao="comecar" disabled><i></i>Começar</button>' : espe(d)}
      <button type="button" class="jg-sec" data-acao="${d.sala ? 'sair">Sair' : 'voltar">Voltar'}</button>
      ${d.aviso ? `<p class="jg-aviso" role="status">${esc(d.aviso)}</p>` : ''}`;
    const lugares = $$('.ra-lugar', r), cont = $('.ra-rot b', r), freq = $('.ra-freq', r), vivos = new Map();
    if (d.sala) r.dataset.sala = 1;
    return {
      senta(k, j, animar) {
        const tira = manda(d) && !minha(k), tag = tira ? 'button' : 'div'; // só quem manda tira, e nunca a si
        const el = h(`<${tag} class="ra-loc${animar ? ' entra' : ''}"${tira ? ` type="button" data-tira="${k}" aria-label="Tirar ${esc(j.nome)}"` : ''}><i class="ra-on"></i>${mic(j)}<span class="ra-dymo${longo(j)}">${esc(j.nome)}</span>${minha(k) ? '<span class="ra-voce">você</span>' : tira ? '<i class="jg-x">×</i>' : ''}</${tag}>`);
        vivos.set(k, { el, svg: $('.mic', el), t: rnd() * 2, fala: animar, ble: animar ? 0.9 : 0, ab: 0, k });
        lugares[k].textContent = ''; lugares[k].appendChild(el); lugares[k].classList.add('cheio');
        lugares[k].classList.toggle('fora', j.on === false); lugares[k].classList.toggle('eu', !!minha(k));
      },
      liga(k, on) { lugares[k].classList.toggle('fora', !on); },
      sai(k) {
        const b = vivos.get(k); if (!b) return;
        vivos.delete(k); b.el.removeAttribute('data-tira'); b.el.classList.remove('entra'); b.el.classList.add('sai');
        setTimeout(() => { b.el.remove(); if (!vivos.has(k)) lugares[k].classList.remove('cheio', 'fora', 'eu'); }, 600);
      },
      conta(n) { cont.textContent = n; },
      copiado(sim) { if (!freq) return; freq.classList.toggle('ok', sim); $('b', freq).textContent = sim ? 'copiado' : 'copiar'; },
      quadro(dt, t) {
        vivos.forEach((b) => {
          b.t -= dt; if (b.ble > 0) b.ble -= dt;
          if (b.t <= 0) { b.fala = !b.fala && rnd() < 0.5; b.t = b.fala ? 0.7 + rnd() * 1.3 : 0.8 + rnd() * 2.4; }
          const alvo = b.ble > 0 ? 0.6 + 0.4 * Math.sin(t * 18) : b.fala ? 0.5 + 0.5 * Math.sin(t * (7 + b.k)) * Math.sin(t * 2.3 + b.k) : 0;
          b.ab += (Math.max(0, alvo) - b.ab) * Math.min(1, dt * 14);
          mexe(b.svg, Math.sin(t * 2 + b.k) * 3 * (b.fala || b.ble > 0 ? 2 : 0.4), b.ab);
          b.el.classList.toggle('fala', b.fala || b.ble > 0);
        });
      },
    };
  }

  function semmic(r, d) {
    r.innerHTML = `<div class="ra-mudo so-largo">${mic({ k: 0 })}</div><div class="jg-meio"><div class="ra-placa"><i></i><span>fora do ar</span></div><h2 class="jg-tit">Sem microfone</h2><p class="jg-txt">${esc(d.texto)}</p></div>
      <button class="ra-cta" type="button" data-acao="falsa"><i></i>Usar voz de mentira</button><button type="button" class="jg-sec" data-acao="voltar">Voltar</button>`;
  }

  function passe(r, d) {
    r.style.setProperty('--c', cor(d.jogador));
    r.innerHTML = `<p class="jg-peq">passe o celular para</p><div class="jg-pmic">${mic(d.jogador)}</div><h2 class="jg-nomao">${esc(d.jogador.nome)}</h2>
      <span class="ra-dymo">${{ gravar: 'hora de gravar', palpitar: 'hora do palpite', votar: 'hora do voto' }[d.motivo]}</span>
      <button class="ra-cta" type="button" data-acao="peguei">Peguei</button>`;
    const svg = $('.mic', r);
    return { quadro(dt, t) { mexe(svg, Math.sin(t * 3) * 7, 0.5 + 0.5 * Math.sin(t * 6)); } };
  }

  function junto(r, d) {
    r.innerHTML = `<p class="jg-peq">celular no meio da roda</p><div class="jg-roda">${d.jogadores.map((j) => `<span>${mic(j)}</span>`).join('')}</div><h2 class="jg-nomao">Todo mundo</h2>
      <button class="ra-cta" type="button" data-acao="junto"><i></i>${esc(d.botao)}</button>`;
    const svgs = $$('.mic', r);
    return { quadro(dt, t) { svgs.forEach((s, k) => mexe(s, Math.sin(t * 3 + k) * 6, 0.5 + 0.5 * Math.sin(t * 5 + k * 2))); } };
  }

  function gravar(r, d) {
    const txt = d.pedaco.txt;
    r.innerHTML = `
      <header class="ra-topo"><span class="ra-dymo">${esc(d.jogador.nome)}</span>
        <div class="ra-placa"><i></i><span class="p">em espera</span><span class="g">gravando</span><span class="f">gravado</span><span class="v">não ouvi</span></div>
        <span class="ra-dymo cl">${d.i + 1}/${d.total}</span></header>
      <div class="ra-ficha"><small>leia em voz alta</small>
        <div class="ra-pedaco" style="font-size:${Math.min(9, 27 / (txt.length * 0.56)).toFixed(2)}em;--n:${txt.length}">${esc(txt)}</div>
        <span class="ra-dymo g">tom: ${esc(d.pedaco.tom)}</span></div>
      ${mesa(`<div class="ra-cont">${seg(d.dur)}</div>`)}
      <button class="ra-rec" type="button" data-acao="rec" aria-label="Gravar"><i></i></button>
      <p class="ra-acao"><span class="p">toque e fale</span><span class="g">no ar...</span><span class="v">toque e fale de novo</span></p>
      <div class="jg-ctrl"><button type="button" data-acao="ouvir">ouvir</button><button type="button" data-acao="denovo">de novo</button><button type="button" class="pri" data-acao="proximo">${d.ultimo ? 'pronto' : 'próximo'}</button></div>`;
    const ag = agulha($('.agulha', r)), cont = $('.ra-cont', r);
    return { quadro(dt, t, s) { ag.alvo = s.amp * 0.95; ag.passo(dt); const x = seg(s.resta); if (cont.textContent !== x) cont.textContent = x; } };
  }

  const palpiteHtml = (p) => `<div class="jg-pl" style="--c:${cor(p.jogador)}"><b>${esc(p.jogador.nome)}</b><span>${p.palavras.map((w) => (w.ok ? `<mark>${esc(w.txt)}</mark>` : esc(w.txt))).join(' ') || '(nada)'}</span>${p.mult > 1 ? '<small>de fora 2×</small>' : ''}<em>+${p.pts}</em></div>`;
  function fita(r, d) {
    const ps = d.pedacos, cego = d.cego;
    r.dataset.cego = cego ? 1 : 0;
    r.innerHTML = `
      <header class="ra-topo"><span class="ra-logo p">Boca a Boca</span><div class="ra-placa ar"><i></i><span>no ar</span></div></header>
      <div class="ra-sub"><span class="ra-dymo cl">rodada ${d.rodada + 1} · frase ${d.frase + 1}/${d.total}</span><span class="ra-dymo modo">${cego ? 'às cegas' : 'revelada'}</span></div>
      <div class="ra-cabine">
        <div class="ra-alto"></div>
        <div class="ra-solo">${ps.map((x) => `<div class="ra-um">${mic(x.jogador)}</div>`).join('')}<div class="ra-ondas"><i></i><i></i><i></i></div></div>
        <div class="ra-quem"><b></b><span class="ra-dymo g"></span></div>
        <div class="ra-elenco${d.elenco.length > 4 ? ' muitos' : ''}">${d.elenco.map((j, k) => `<span style="--k:${k}">${mic(j)}<em class="ra-dymo">${esc(j.nome)}</em></span>`).join('')}</div>
        ${cego ? '' : `<div class="jg-palps${d.palpites.length > 5 ? ' muitos' : ''}${d.palpites.length > 7 ? ' oito' : ''}">${d.palpites.map(palpiteHtml).join('')}</div>`}
        ${d.fora ? `<span class="ra-dymo cl jg-fora">de fora: ${esc(d.fora.nome)}</span>` : ''}
      </div>
      ${mesa()}
      <div class="ra-janela"><div class="ra-fitona">${ps.map((x) => `<div class="ra-seg" style="--c:${cor(x.jogador)}"><em class="ra-dono so-largo">${esc(x.jogador.nome)}</em><b>${cego ? '' : esc(x.txt)}</b></div>`).join('')}</div><i class="ra-cabeca"></i></div>
      <div class="ra-letreiro"><p class="l1"></p><p class="l2" style="--n:${cego ? 1 : d.texto.length || 1}">${cego ? '' : esc(d.texto)}</p></div>
      <div class="jg-ctrl on">${manda(d) ? '<button type="button" data-acao="denovo">de novo</button>' : ''}${cego ? '' : '<button type="button" data-acao="baixar">baixar</button>'}${manda(d) ? `<button type="button" class="pri" data-acao="proxima">${esc(d.botao)}</button>` : espe(d)}</div>`;
    const um = $$('.ra-um', r), segs = $$('.ra-seg', r), fitona = $('.ra-fitona', r), solo = $('.ra-solo', r), cab = $('.ra-cabine', r);
    const quemB = $('.ra-quem b', r), quemT = $('.ra-quem .ra-dymo', r), l1 = $('.l1', r), ag = agulha($('.agulha', r));
    // cada trecho da fita tem a largura do seu tempo, mas nunca menor que o texto do pedaço (gravações aparadas são curtas)
    const fimDe = (k) => (k + 1 < ps.length ? ps[k + 1].ini : d.dur);
    const larg = ps.map((x, k) => Math.max((fimDe(k) - x.ini) * PX, cego ? 0 : x.txt.length * 1.4 + 2.4)), acum = [0];
    larg.forEach((w, k) => { acum.push(acum[k] + w); segs[k].style.width = w.toFixed(2) + 'em'; segs[k].insertAdjacentHTML('afterbegin', onda(k, w)); });
    fitona.style.setProperty('--tot', acum[acum.length - 1].toFixed(2)); // no computador a fita inteira aparece no fim
    const lugar = (t) => { let i = 0; while (i + 1 < ps.length && ps[i + 1].ini <= t) i++; return acum[i] + Math.max(0, Math.min(1, (t - ps[i].ini) / (fimDe(i) - ps[i].ini))) * larg[i]; };
    const rola = (x) => { fitona.style.transform = `translateX(${(-x).toFixed(3)}em)`; };
    let ex = PADRAO;
    return {
      fase(nome) {
        if (nome === 'entrada') l1.textContent = cego ? 'escute...' : 'valendo!';
        if (nome === 'tocando') { segs.forEach((s) => { s.className = 'ra-seg'; }); rola(0); }
        if (nome === 'pergunta' || nome === 'fim') {
          ag.alvo = 0; cab.style.setProperty('--amp', 0); solo.style.transform = ''; segs.forEach((s) => { s.className = 'ra-seg ja'; });
          l1.textContent = nome === 'pergunta' ? 'qual é a frase?' : ''; rola(acum[acum.length - 1]);
        }
      },
      pedaco(i) {
        um.forEach((u, k) => u.classList.toggle('on', k === i));
        if (i < 0) return;
        const x = ps[i], c = cor(x.jogador); ex = (!parado.matches && EXPR[x.tom]) || PADRAO;
        quemB.textContent = x.jogador.nome; quemB.style.color = c; quemT.textContent = 'tom: ' + x.tom;
        segs.forEach((s, k) => { s.className = 'ra-seg' + (k < i ? ' ja' : k === i ? ' agora' : ''); });
        cab.style.setProperty('--c', c);
      },
      quadro(dt, t, s) {
        ag.passo(dt);
        if (s.fase !== 'tocando' || s.atual < 0) return;
        rola(lugar(s.pos)); ag.alvo = s.amp; l1.textContent = seg(s.pos);
        const e = ex(s.amp, t);
        mexe(um[s.atual].firstElementChild, e.inc, s.amp);
        solo.style.transform = parado.matches ? '' : `translateY(${e.pulo.toFixed(2)}em) scale(${e.esc})`;
        cab.style.setProperty('--amp', s.amp.toFixed(3));
      },
    };
  }

  function palpite(r, d) {
    r.innerHTML = `
      <header class="ra-topo"><span class="ra-dymo">${esc(d.jogador.nome)}</span>${d.deFora ? '<span class="ra-dymo g">de fora: vale 2×</span>' : ''}<span class="ra-dymo cl">frase ${d.i + 1}/${d.total}</span></header>
      <form class="jg-campo" data-form="palpite"><label for="palpite">qual é a frase?</label>
        <input id="palpite" name="palpite" type="text" maxlength="90" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" placeholder="escreva o que ouviu"></form>
      ${mesa()}
      <button type="button" class="jg-ouvir" data-acao="ouvir"><i></i><span>ouvir</span></button>
      <button class="ra-cta" type="button" data-acao="proximo">${d.ultimo ? 'Pronto' : 'Próxima'}</button>`;
    const ag = agulha($('.agulha', r));
    return { tocando(sim) { r.dataset.fase = sim ? 'tocando' : ''; }, quadro(dt, t, s) { ag.alvo = s.amp; ag.passo(dt); } };
  }

  function placar(r, d) {
    r.innerHTML = `
      <header class="ra-topo"><span class="ra-logo p">Boca a Boca</span><span class="ra-dymo cl">rodada ${d.rodada + 1}/${d.rodadas}</span></header>
      <h2 class="jg-tit">Placar</h2>
      <div class="jg-linhas${d.linhas.length > 7 ? ' muitos' : ''}">${d.linhas.map((l, k) => `<div class="jg-lin" style="--c:${cor(l.jogador)};--w:${(l.frac * 100).toFixed(1)}%;--f:${l.frac.toFixed(3)};--k:${k}"><span class="jg-mm">${mic(l.jogador)}</span><div><b>${esc(l.jogador.nome)}</b><i></i></div><em>${l.pontos}</em><small>+${l.ganho}</small></div>`).join('')}</div>
      ${manda(d) ? `<button class="ra-cta" type="button" data-acao="seguir"><i></i>${esc(d.botao)}</button>` : espe(d)}`;
  }

  const semAudio = (f) => (f.tem === false ? ' disabled' : ''); // este aparelho não tem o áudio daquela fita
  const tocar = (f) => `<button type="button" class="jg-play" data-toca="${f.i}" aria-label="Ouvir"${semAudio(f)}><i></i></button>`;
  function voto(r, d) {
    r.innerHTML = `<header class="ra-topo"><span class="ra-dymo">${esc(d.jogador.nome)}</span><span class="ra-dymo cl">voto</span></header>
      <h2 class="jg-tit">A mais engraçada</h2>
      <div class="jg-fitas">${d.fitas.map((f) => `<div class="jg-ft" data-fita="${f.i}">${tocar(f)}<button type="button" class="jg-frase">${esc(f.texto)}</button></div>`).join('')}</div>
      <button class="ra-cta" type="button" data-acao="votar" disabled><i></i>Votar</button>`;
  }

  function final(r, d) {
    r.style.setProperty('--c', cor(d.campeoes[0]));
    r.innerHTML = `
      <header class="ra-topo"><span class="ra-logo p">Boca a Boca</span><span class="ra-dymo cl">fim de jogo</span></header>
      <div class="jg-campeao"><span class="jg-cmic">${mic(d.campeoes[0])}</span><div><small>${d.empate ? 'empate' : 'ganhou'}</small><b class="${d.empate ? 'emp' : ''}">${d.campeoes.map((j) => esc(j.nome)).join(' e ')}</b><em>${d.pontos} pontos</em></div></div>
      <div class="jg-resto">${d.resto.map((l) => `<span style="--c:${cor(l.jogador)}"><b>${esc(l.jogador.nome)}</b> ${l.pontos}</span>`).join('')}</div>
      <div class="jg-fitas">${d.fitas.map((f) => `<div class="jg-ft">${tocar(f)}<span class="jg-frase">${esc(f.texto)}</span>${f.melhor ? `<small>mais engraçada · ${f.votos} ${f.votos === 1 ? 'voto' : 'votos'}</small>` : ''}<button type="button" class="jg-baixa" data-baixa="${f.i}" aria-label="Baixar"${semAudio(f)}><i></i></button></div>`).join('')}</div>
      ${d.sala ? `<div class="jg-ctrl on"><button type="button" data-acao="apagar">Sair</button>${manda(d) ? '<button type="button" class="pri" data-acao="denovo">Jogar de novo</button>' : espe(d)}</div>` : '<button class="ra-cta" type="button" data-acao="apagar"><i></i>Apagar áudios</button>'}`;
    const svg = $('.jg-cmic .mic', r);
    return { quadro(dt, t) { mexe(svg, Math.sin(t * 4) * 8, 0.5 + 0.5 * Math.sin(t * 7)); } };
  }

  function espera(r, d) { r.innerHTML = `<div class="so-largo">${rolo()}</div><p class="jg-peq">${esc(d.texto)}</p><div class="so-largo">${rolo()}</div>`; }

  (window.Peles = window.Peles || {}).radio = {
    nome: 'Rádio',
    fundo: { claro: '#f3f1ea', escuro: '#0e0e10' },
    telas: { inicio, aguarde, sala, semmic, passe, junto, gravar, fita, palpite, placar, voto, final, espera },
  };
})();
