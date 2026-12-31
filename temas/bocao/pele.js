/* Tema BOCÃO: cada jogador é uma boca de borracha. Segue temas/CONTRATO.md e temas/CONTRATO-SALAS.md.
   As bocas são SVG redesenhado por molas; o resto da animação é CSS (transform e opacity). */
(function () {
  'use strict';
  const $ = (s, r) => r.querySelector(s), $$ = (s, r) => [...r.querySelectorAll(s)];
  const TROCAS = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => TROCAS[c]);
  const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const rnd = Math.random, sen = Math.sin;
  const prende = (n, a, b) => Math.max(a, Math.min(b, n));
  const r1 = (n) => Math.round(n * 10) / 10;
  const virgula = (n) => Math.max(0, n).toFixed(1).replace('.', ',');
  const menosMovimento = window.matchMedia('(prefers-reduced-motion: reduce)');
  const calmo = () => menosMovimento.matches;
  // maior letra (em em) que faz o texto caber na largura pedida, na fonte de título
  const tam = (txt, max, larg) => Math.min(max, larg / (Math.max(1, txt.length) * 0.6)).toFixed(2) + 'em';
  /* letra do celular e, em --fl, a do computador (o CSS escolhe em body[data-forma=largo]) */
  const tamanhos = (alto, largo) => `font-size:${alto};--fl:${largo}`;
  const reanima = (el, classe) => { el.classList.remove(classe); void el.offsetWidth; el.classList.add(classe); };

  /* ---------- as 8 bocas (uma por lugar) ----------
     ls, vale, li: altura do lábio de cima, do vale do meio e do lábio de baixo; lw: largura */
  const BOCAS = [
    { ls: 47, vale: 25, li: 56, lw: 1, dentes: 'certos', extra: 'pinta' },
    { ls: 38, vale: 31, li: 47, lw: 1.06, dentes: 'banguela', extra: 'sardas' },
    { ls: 45, vale: 33, li: 60, lw: 0.86, dentes: 'aparelho' },
    { ls: 34, vale: 27, li: 46, lw: 1, dentes: 'dentuco', extra: 'bigode' },
    { ls: 40, vale: 28, li: 48, lw: 0.96, dentes: 'ouro', extra: 'barbicha' },
    { ls: 31, vale: 22, li: 38, lw: 1.12, dentes: 'presas' },
    { ls: 38, vale: 34, li: 52, lw: 0.98, dentes: 'certos', lingua: 0.85 },
    { ls: 43, vale: 27, li: 54, lw: 1.02, dentes: 'serra', extra: 'argola' },
  ];
  const NEUTRA = { ls: 44, vale: 29, li: 54, lw: 1, dentes: 'certos' };
  const EXTRAS = {
    pinta: '<circle cx="-70" cy="-46" r="6" class="b-pelo"/>',
    sardas: '<g class="b-som"><circle cx="-84" cy="-34" r="3.6"/><circle cx="-72" cy="-45" r="3.6"/><circle cx="-92" cy="-48" r="3.6"/><circle cx="84" cy="-34" r="3.6"/><circle cx="72" cy="-45" r="3.6"/><circle cx="92" cy="-48" r="3.6"/></g>',
    bigode: '<path class="b-pelo" d="M0 -42C-10 -55 -34 -60 -52 -51C-64 -45 -70 -37 -84 -40C-76 -26 -54 -25 -40 -29C-26 -33 -10 -35 0 -32C10 -35 26 -33 40 -29C54 -25 76 -26 84 -40C70 -37 64 -45 52 -51C34 -60 10 -55 0 -42Z"/>',
    barbicha: '<path class="b-pelo" d="M-19 5C-8 -1 8 -1 19 5C18 21 8 32 0 40C-8 32 -18 21 -19 5Z"/>',
    argola: '<path d="M-8 -7a10 10 0 1 0 16 0" fill="none" stroke="#ffc93c" stroke-width="5" stroke-linecap="round"/>',
  };
  const NO_QUEIXO = { barbicha: 1, argola: 1 };

  function dentes(tipo) {
    let s = '';
    for (let k = 0; k < 8; k++) {
      const x = -68 + k * 17, meio = k === 3 || k === 4;
      let alt = 21, cor = '';
      if (tipo === 'banguela' && k === 4) continue;
      if (tipo === 'dentuco' && meio) alt = 35;
      if (tipo === 'ouro' && k === 2) cor = ' style="fill:#ffc93c"';
      if (tipo === 'serra') { s += `<path class="b-dente" d="M${x} -10H${x + 16.5}V8L${x + 8.2} 27L${x} 8Z"/>`; continue; }
      if (tipo === 'presas' && (k === 2 || k === 5)) { s += `<path class="b-dente" d="M${x} -10H${x + 16}V14Q${x + 12} 32 ${x + 8} 42Q${x + 4} 32 ${x} 14Z"/>`; continue; }
      s += `<rect class="b-dente"${cor} x="${x}" y="-10" width="16" height="${alt + 10}" rx="5"/>`;
      if (tipo === 'aparelho') s += `<rect x="${x + 4.5}" y="5" width="7" height="8" rx="2" fill="#7f97b0"/>`;
    }
    if (tipo === 'aparelho') s += '<path d="M-70 9H70" stroke="#7f97b0" stroke-width="2.6"/>';
    return s;
  }
  const DENTES_DE_BAIXO = Array.from({ length: 6 }, (_, k) => `<rect class="b-dente b" x="${-48 + k * 16}" y="0" width="15" height="26" rx="5"/>`).join('');

  let seq = 0;
  /* Uma boca viva. k: lugar do jogador (null = boca da casa). o.palco: com sobrancelhas, adereços e ecos.
     Alvos: ao (abertura), aw (largura), as (sorriso, -1 a 1), aa (canto torto), al (língua para fora). */
  function boca(k, o) {
    o = o || {};
    const F = k == null ? NEUTRA : BOCAS[k], id = 'bocao' + (++seq), queixo = NO_QUEIXO[F.extra];
    const el = h(`<svg class="boca${k == null ? '' : ' k' + k}" viewBox="${o.palco ? '-116 -112 232 226' : '-104 -72 208 150'}" aria-hidden="true">
      <defs><clipPath id="${id}"><path/></clipPath></defs>
      ${o.palco ? '<path class="b-eco e2"/><path class="b-eco"/>' : ''}
      ${o.palco ? '<g class="b-antena"><path d="M0 -44V-92"/><circle cy="-98" r="10"/><rect x="-100" y="-14" width="22" height="26" rx="5"/><rect x="78" y="-14" width="22" height="26" rx="5"/></g>' : ''}
      ${queixo && F.extra === 'barbicha' ? `<g class="b-ex">${EXTRAS.barbicha}</g>` : ''}
      <path class="b-som b-base" transform="translate(0 8)"/><path class="b-lab"/><path class="b-vao"/>
      <g clip-path="url(#${id})"><path class="b-uvula" d="M-7 -30H7V2A9 9 0 1 1 -7 2Z"/><g class="b-baixo">${DENTES_DE_BAIXO}</g><ellipse class="b-lin" ry="25"/><g class="b-cima">${dentes(F.dentes)}</g></g>
      <path class="b-fora"/><path class="b-risco"/>
      <path class="b-bri"/><path class="b-bri c"/>
      ${F.extra && F.extra !== 'barbicha' ? `<g class="b-ex">${EXTRAS[F.extra]}</g>` : ''}
      ${o.palco ? '<g class="b-dedo"><path d="M-13 20V-40a13 13 0 0 1 26 0V20C34 22 40 36 38 56C36 84 20 92 0 92S-36 84 -38 56C-40 36 -34 24 -13 20Z"/><path class="u" d="M-7 -36a7 9 0 0 1 14 0v7h-14z"/><path class="d" d="M-36 46H4a9 9 0 0 1 0 18H-34"/></g><path class="b-sob"/><path class="b-sob"/>' : ''}
    </svg>`);
    const q = (s) => $(s, el);
    const p = { base: q('.b-base'), lab: q('.b-lab'), vao: q('.b-vao'), clip: q('clipPath path'), lin: q('.b-lin'), cima: q('.b-cima'), baixo: q('.b-baixo'), uv: q('.b-uvula'),
      fora: q('.b-fora'), risco: q('.b-risco'), bri: q('.b-bri'), bri2: q('.b-bri.c'), ex: q('.b-ex'), eco: $$('.b-eco', el), sob: $$('.b-sob', el) };
    const b = { el, k, o: 0, w: 1, s: 0.5, a: 0, l: 0, ao: 0, aw: 1, as: 0.5, aa: 0, al: 0, vo: 0, vw: 0, vs: 0, va: 0, vl: 0, sob: [0, 0, 0], asob: [0, 0, 0], parada: false };

    b.desenhar = () => {
      const a = prende(b.o, 0, 1.3), w = Math.max(0.42, b.w), W = w * F.lw;
      const cx = 88 * W, cs = -b.s * (b.s < 0 ? 24 : 13), cE = cs + b.a * 13, cD = cs - b.a * 13;
      const topo = -F.ls - 9 * a, vale = -F.vale - 9 * a, base = F.li + 48 * a, lado = 0.72 * F.li + 40 * a;
      const lab = `M${r1(-cx)} ${r1(cE)}C${r1(-62 * W)} ${r1(topo * 0.68 + cE * 0.3)} ${r1(-38 * W)} ${r1(topo - 5)} ${r1(-19 * W)} ${r1(topo)}Q0 ${r1(vale)} ${r1(19 * W)} ${r1(topo)}`
        + `C${r1(38 * W)} ${r1(topo - 5)} ${r1(62 * W)} ${r1(topo * 0.68 + cD * 0.3)} ${r1(cx)} ${r1(cD)}`
        + `C${r1(66 * W)} ${r1(lado)} ${r1(32 * W)} ${r1(base)} 0 ${r1(base)}C${r1(-32 * W)} ${r1(base)} ${r1(-66 * W)} ${r1(lado)} ${r1(-cx)} ${r1(cE)}Z`;
      const ix = 69 * W, iE = cE * 0.9, iD = cD * 0.9, im = (iE + iD) / 2, ty = -3 - 24 * Math.min(1, a * 2.2), by = 3 + 80 * a;
      const vao = `M${r1(-ix)} ${r1(iE)}Q0 ${r1(ty)} ${r1(ix)} ${r1(iD)}Q0 ${r1(by)} ${r1(-ix)} ${r1(iE)}Z`;
      p.lab.setAttribute('d', lab); p.base.setAttribute('d', lab); p.vao.setAttribute('d', vao); p.clip.setAttribute('d', vao);
      p.eco.forEach((e) => e.setAttribute('d', lab));
      const cima = (im + ty) / 2, fundo = (im + by) / 2;
      p.cima.setAttribute('transform', `translate(0 ${r1(cima)}) scale(${r1(W * 10) / 10} 1)`);
      p.baixo.setAttribute('transform', `translate(0 ${r1(fundo - 8 + (1 - Math.min(1, a)) * 16)}) scale(${r1(W * 10) / 10} 1)`);
      p.uv.setAttribute('transform', `translate(0 ${r1(cima + 22 + a * 3)})`);
      p.lin.setAttribute('cy', r1(fundo - 1 + (1 - Math.min(1, a)) * 14)); p.lin.setAttribute('rx', r1(42 * W));
      const L = b.l;
      if (L > 0.03) {
        const y0 = Math.max(im * 0.2, fundo - 12), y1 = base + L * 26 - 6, lx = 23 * Math.min(1, W);
        p.fora.setAttribute('d', `M${r1(-lx)} ${r1(y0)}V${r1(y1 - lx)}a${r1(lx)} ${r1(lx)} 0 0 0 ${r1(lx * 2)} 0V${r1(y0)}Q0 ${r1(y0 + 5)} ${r1(-lx)} ${r1(y0)}Z`);
        p.risco.setAttribute('d', `M0 ${r1(y0 + 7)}V${r1(y1 - lx * 0.7)}`);
      } else { p.fora.setAttribute('d', ''); p.risco.setAttribute('d', ''); }
      p.bri.setAttribute('d', `M${r1(-50 * W)} ${r1(F.li * 0.5 + 33 * a)}Q${r1(-37 * W)} ${r1(F.li * 0.75 + 41 * a)} ${r1(-17 * W)} ${r1(F.li * 0.82 + 46 * a)}`);
      p.bri2.setAttribute('d', `M${r1(-38 * W)} ${r1(topo + 7)}Q${r1(-30 * W)} ${r1(topo + 3)} ${r1(-22 * W)} ${r1(topo + 6)}`);
      if (p.ex) p.ex.setAttribute('transform', queixo ? `translate(${F.extra === 'argola' ? r1(30 * W) : 0} ${r1(F.extra === 'argola' ? base - 9 : base - 1)})` : `translate(0 ${r1(-9 * a)}) scale(${r1((0.4 + W * 0.6) * 100) / 100} 1)`);
      if (p.sob.length) {
        const [alt, ang, dif] = b.sob; // altura, raiva (+) ou pena (-), uma mais alta que a outra
        [-1, 1].forEach((l, n) => {
          const y = topo - 24 - alt * 15 - (l > 0 ? dif * 17 : -dif * 5), xi = l * 17, xf = l * (56 + 6 * w);
          p.sob[n].setAttribute('d', `M${r1(xi)} ${r1(y + ang * 13)}Q${r1((xi + xf) / 2)} ${r1(y - 11 - ang * 3)} ${r1(xf)} ${r1(y - ang * 9 + 2)}`);
        });
      }
    };
    const mola = (n, dt, k2, c) => { const v = 'v' + n; b[v] += ((b['a' + n] - b[n]) * k2 - b[v] * c) * dt; b[n] += b[v] * dt; };
    b.anda = (dt, forca) => {
      const passos = Math.max(1, Math.ceil(dt / 0.012)), d = dt / passos;
      let mexe = 0;
      for (let i = 0; i < passos; i++) { mola('o', d, forca || 340, 21); mola('w', d, 230, 15); mola('s', d, 170, 15); mola('a', d, 170, 15); mola('l', d, 150, 11); }
      for (let i = 0; i < 3; i++) { const v = (b.asob[i] - b.sob[i]) * Math.min(1, dt * 14); b.sob[i] += v; mexe += Math.abs(v); }
      ['o', 'w', 's', 'a', 'l'].forEach((n) => { mexe += Math.abs(b['v' + n]) * 0.02 + Math.abs(b['a' + n] - b[n]); });
      if (mexe < 0.002) { if (b.parada) return; b.parada = true; } else b.parada = false; // em repouso não redesenha
      b.desenhar();
    };
    b.fixa = (o2, w, s) => { b.o = b.ao = o2; b.w = b.aw = w; b.s = b.as = s; b.l = b.al = F.lingua || 0; b.vo = b.vw = b.vs = b.va = b.vl = 0; b.a = b.aa = 0; b.parada = false; b.desenhar(); return b; };
    return b.fixa(0, 1, 0.5);
  }
  const mini = (k, o, s) => boca(k).fixa(o == null ? 0.16 : o, 1, s == null ? 1 : s).el.outerHTML;

  // boca que conversa sozinha (sala, roda, coro): fala um pouco, sorri, descansa
  function tagarela(b, dt, t, solta) {
    const n = b.k || 0;
    b.t = (b.t == null ? rnd() * 2 : b.t) - dt;
    if (b.ble > 0) { b.ble -= dt; b.ao = 1.1; b.aw = 1.08; b.as = 1; return b.anda(dt); }
    if (b.t <= 0) { b.fala = !b.fala && rnd() < (solta || 0.55); b.t = b.fala ? 0.5 + rnd() : 0.6 + rnd() * 2.2; b.as = b.fala ? 0.3 : rnd() < 0.5 ? 1 : 0.3; }
    b.ao = b.fala && !calmo() ? 0.12 + 0.7 * Math.abs(sen(t * (7.5 + n * 0.9))) * (0.55 + 0.45 * sen(t * 3.1 + n)) : 0.04;
    b.aw = b.fala ? 0.95 + 0.1 * sen(t * 5 + n) : 1;
    b.anda(dt);
  }

  /* ---------- jeito de corpo de cada tom ----------
     corpo(a, t, q): a = volume de agora, t = relógio, q = segundos desde que este pedaço começou.
     Devolve abertura (o), largura (w), sorriso (s), canto (c), língua (l), sobrancelhas (sob) e a pose: x, y (em), rot (graus), ex, ey (escala). */
  const degrau = (n, d) => Math.round(n * d) / d;
  const TONS = {
    'sussurrando': { solta: 'ar', limiar: 0.12, cada: 0.2, corpo: (a, t) => ({ o: Math.min(0.7, a * 1.4), w: 0.6, s: 0.1, sob: [0.5, -0.3, 0], x: -1.2 + sen(t * 2) * 0.6, y: 1.2, rot: -7, ex: 0.78, ey: 0.78 }) },
    'bravo': { solta: ['#', '!', '@', '*'], limiar: 0.42, cada: 0.09, treme: 1, corpo: (a, t) => ({ o: a, w: 1.1, s: -1, sob: [-0.55, 1.25, 0], x: 0, y: a * 0.9, rot: sen(t * 23) * a * 2.5, ex: 1.04 + a * 0.1, ey: 1 }) },
    'cantando ópera': { solta: ['♪', '♫'], limiar: 0.3, cada: 0.22, corpo: (a, t) => ({ o: a * 1.25, w: 0.74 + 0.03 * sen(t * 34) * a, s: 0, sob: [0.7, -0.7, 0], x: sen(t * 2.6) * 1.8, y: -a * 0.6, rot: sen(t * 2.6) * 8, ex: 1.06 - a * 0.04, ey: 1.02 + a * 0.12 }) },
    'narrador de futebol': { solta: 'gota', limiar: 0.38, cada: 0.05, corpo: (a, t, q) => { const g = Math.min(1, q / 1.4); return { o: a * 1.3, w: 1.1, s: 0.8, sob: [1.1, 0.2, 0], x: sen(t * 9) * 0.6 * a, y: -Math.abs(sen(t * 8)) * a * 1.8, rot: sen(t * 9) * 3 * a, ex: 0.96 + g * 0.16 + a * 0.05, ey: 0.96 + g * 0.16 }; } },
    'robô': { solta: ['0', '1'], limiar: 0.3, cada: 0.14, dura: 1, corpo: (a, t) => ({ o: degrau(a, 3), w: 0.92, s: 0, sob: [degrau(0.5 + sen(t * 4), 1), 0, 0], x: degrau(sen(t * 3.4) * 1.4, 1), y: 0, rot: degrau(sen(t * 5), 1) * 7, ex: 1, ey: 1 }) },
    'chorando': { solta: 'lagrima', limiar: 0.05, cada: 0.09, corpo: (a, t) => ({ o: a * 0.9, w: 0.94 + sen(t * 31) * 0.035, s: -1, sob: [0.35, -1.3, 0], x: sen(t * 17) * 0.25, y: 1 + a * 0.6, rot: -4 + sen(t * 3) * 3, ex: 0.94, ey: 0.96 + a * 0.05 }) },
    'com sono': { solta: ['z', 'Z'], limiar: -1, cada: 0.42, corpo: (a, t) => ({ o: 0.06 + a * 0.75, w: 0.86, s: -0.25, l: 0.35, sob: [-0.7, -0.5, 0], x: 1, y: 1.8 + sen(t * 1.7) * 0.7, rot: 11 + sen(t * 1.7) * 5, ex: 1.04 + sen(t * 1.7) * 0.03, ey: 0.9 - sen(t * 1.7) * 0.04 }) },
    'fofoqueiro': { solta: ['blá', 'blá', 'ih'], limiar: 0.25, cada: 0.2, corpo: (a, t) => ({ o: a * 0.85, w: 0.8, s: 0.7, c: sen(t * 2.2) > 0 ? 0.8 : -0.8, sob: [0.2 + 0.5 * sen(t * 13), 0, 0], x: sen(t * 2.2) * 3.4, y: -Math.abs(sen(t * 11)) * 0.9, rot: sen(t * 2.2) * 10, ex: 0.94, ey: 0.94 }) },
    'vilão de novela': { solta: ['HA'], limiar: 0.45, cada: 0.3, corpo: (a, t, q) => ({ o: a * 0.95, w: 1.08, s: 0.9, c: 0.95, sob: [0, 0.8, 0.95], x: 0, y: -a * 0.5, rot: -7 + sen(t * 1.2) * 2, ex: 0.92 + Math.min(0.24, q * 0.12), ey: 0.92 + Math.min(0.24, q * 0.12) }) },
  };
  const COMUM = { corpo: (a, t) => ({ o: a, w: 1, s: 0.4, sob: [0, 0, 0], x: 0, y: -a * 0.5, rot: sen(t * 7) * 3 * a, ex: 1, ey: 1 }) };
  function posar(b, corpo, tom, a, t, q, dt) {
    const T = TONS[tom] || COMUM, c = T.corpo(a, t, q), F = BOCAS[b.k] || NEUTRA;
    b.ao = c.o; b.aw = c.w * (1 - a * 0.05); b.as = c.s; b.aa = c.c || 0; b.al = Math.max(c.l || 0, (F.lingua || 0) * (1 - 0.35 * a)); b.asob = c.sob;
    b.anda(dt, T.dura ? 900 : 380);
    if (calmo()) { corpo.style.transform = ''; return; }
    const j = T.treme ? a * 1.1 : 0;
    corpo.style.transform = `translate(${(c.x + (rnd() - 0.5) * j).toFixed(2)}em,${(c.y + (rnd() - 0.5) * j).toFixed(2)}em) rotate(${c.rot.toFixed(2)}deg) scale(${c.ex.toFixed(3)},${c.ey.toFixed(3)})`;
  }
  // o que sai da boca: letras, gotas, lágrimas, sopro
  function soltar(onde, tipo, forca) {
    if (calmo() || onde.childElementCount > 16) return;
    const el = document.createElement('i'), forma = typeof tipo === 'string';
    if (forma) el.className = tipo; else el.textContent = tipo[Math.floor(rnd() * tipo.length)];
    onde.appendChild(el);
    const lado = rnd() < 0.5 ? -1 : 1, sono = !forma && /z/i.test(tipo[0]);
    let x0 = 0, y0 = 0, x, y, fim, ms = 650 + rnd() * 350;
    if (tipo === 'lagrima') { x0 = lado * (9 + rnd() * 2); y0 = -6; x = x0 + lado * (1 + rnd() * 2); y = 5; fim = 16; ms = 750; }
    else if (tipo === 'gota') { x = (rnd() - 0.5) * 30; y = -4 - rnd() * 7; fim = 8 + rnd() * 6; }
    else if (tipo === 'ar') { x = 8 + rnd() * 5; y = -3 + rnd() * 5; fim = y - 1; lado < 0 && (x = -x); }
    else if (sono) { x = 7 + rnd() * 3; y = -8; fim = -15; ms = 1500; }
    else { x = lado * (8 + rnd() * 7 * (0.5 + forca)); y = -4 - rnd() * 8; fim = y - 4; }
    el.animate([{ transform: `translate(${x0}em,${y0}em) scale(.3)`, opacity: 1 },
      { transform: `translate(${(x0 + x) / 2 + (x - x0) * 0.2}em,${y}em) scale(1.1)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${x}em,${fim}em) scale(.8)`, opacity: 0 }], { duration: ms, easing: 'cubic-bezier(.2,.7,.5,1)' }).onfinish = () => el.remove();
  }

  /* ---------- pedaços de tela ---------- */
  const FUNDO = '<div class="bo-fundo" aria-hidden="true"><i></i><i></i></div>';
  // enfeite só do computador: a bocona aberta onde a turma fica dentro
  const GOELAO = `<div class="bo-goelao" aria-hidden="true"><div class="bo-dentao">${[3.5, 2.5, 1.5, 0.5, 0.5, 1.5, 2.5, 3.5].map((k) => `<i style="--k:${k}"></i>`).join('')}</div><div class="bo-linguao"></div></div>`;
  const cta = (acao, txt, mais) => `<button class="bo-cta" type="button" data-acao="${acao}"${mais || ''}><span>${txt}</span></button>`;
  const quem = (j) => `<span class="bo-quem k${j.k}">${mini(j.k)}<b>${esc(j.nome)}</b></span>`;
  const BICO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="t" d="M8 5.2v13.6a1.4 1.4 0 0 0 2.1 1.2l11-6.8a1.4 1.4 0 0 0 0-2.4l-11-6.8A1.4 1.4 0 0 0 8 5.2z"/><rect class="q" x="5.5" y="5.5" width="13" height="13" rx="3"/></svg>';
  const DESCE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M6.5 10.5L12 16l5.5-5.5M5 20h14"/></svg>';
  const SOL = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.6"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3L7 7M17 17l1.7 1.7M18.7 5.3L17 7M7 17l-1.7 1.7"/></svg>';
  const LUA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="c" d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>';
  const marcaTocando = (r) => (i) => $$('[data-toca]', r).forEach((b) => b.classList.toggle('on', Number(b.dataset.toca) === i));

  const manda = (d) => d.manda !== false;
  // no lugar do botão de avançar, para quem não é o dono da sala
  const esperando = (d) => `<p class="bo-esp">esperando <b>${esc(d.quemManda || 'o dono')}</b><i></i><i></i><i></i></p>`;
  const LOGO = '<h1 class="bo-logo" aria-label="Boca a Boca"><span>BOCA</span><em>a</em><span>BOCA</span></h1>';
  const escolhas = (d) => `<div class="bo-pe"><span class="bo-grupo" role="group" aria-label="Tema">${d.temas.map((x) => `<button type="button" data-tema-id="${esc(x.id)}" aria-pressed="${x.id === d.tema}">${esc(x.nome)}</button>`).join('')}</span>
        <span class="bo-grupo ic" role="group" aria-label="Modo"><button type="button" data-modo-id="claro" aria-label="Claro" aria-pressed="${d.modo === 'claro'}">${SOL}</button><button type="button" data-modo-id="escuro" aria-label="Escuro" aria-pressed="${d.modo === 'escuro'}">${LUA}</button></span></div>`;

  /* ---------- INÍCIO: as oito bocas se revezam no palco, cada uma no seu tom ---------- */
  const ELENCO = ['narrador de futebol', 'bravo', 'cantando ópera', 'vilão de novela', 'robô', 'chorando', 'com sono', 'fofoqueiro'];
  function inicio(r, d) {
    const convite = !!d.codigo;
    r.classList.toggle('convite', convite);
    r.innerHTML = `${FUNDO}${LOGO}
      <div class="bo-palco">${ELENCO.map((tom, k) => `<div class="bo-vez k${k}" data-tom="${tom}"><span class="bo-bolha"></span><div class="bo-corpo"></div></div>`).join('')}<div class="bo-part"></div></div>
      <p class="bo-erro" role="status"></p>
      ${convite ? `<p class="bo-convite">sala <b>${esc(d.codigo)}</b></p>` : ''}
      <form class="bo-porta" data-form="sala"><div class="bo-campos"><input name="nome" maxlength="9" placeholder="seu nome" value="${esc(d.nome || '')}" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="go" aria-label="Seu nome">
        ${convite ? `<input type="hidden" name="codigo" value="${esc(d.codigo)}">` : '<input name="codigo" maxlength="9" placeholder="código" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="go" aria-label="Código da sala" hidden>'}</div>
        <button class="bo-cta" type="submit"><span></span></button></form>
      ${convite ? '' : '<div class="bo-troca"><button type="button" class="bo-leve" data-acao="com-codigo">Entrar com código</button><button type="button" class="bo-leve" data-acao="sem-codigo" hidden>Sem código</button></div>'}
      <div class="bo-outros"><button type="button" class="bo-leve" data-acao="local">Um celular só</button><button type="button" class="bo-leve" data-acao="demo">Demonstração</button></div>
      ${escolhas(d)}`;
    const vezes = $$('.bo-vez', r), corpos = $$('.bo-corpo', r), part = $('.bo-part', r), aviso = $('.bo-erro', r), envia = $('.bo-cta', r), campo = $('[name=codigo]', r), com = $('[data-acao=com-codigo]', r), sem = $('[data-acao=sem-codigo]', r);
    const bs = ELENCO.map((_, k) => { const b = boca(k, { palco: true }); corpos[k].appendChild(b.el); return b; });
    let atual = -1, q = 0, ult = 0, triste = 0, entra = convite, liga = false;
    const rotulo = () => { envia.firstElementChild.textContent = liga ? (entra ? 'Entrando...' : 'Criando...') : entra ? 'Entrar' : 'Criar sala'; };
    const erro = (txt) => { aviso.textContent = txt || ''; if (txt) { triste = 1.6; reanima(aviso, 'pop'); } };
    const codigo = (sim) => { if (convite) return; entra = !!sim; campo.hidden = !sim; com.hidden = !!sim; sem.hidden = !sim; if (!sim) campo.value = ''; rotulo(); };
    function vez(k) {
      if (atual >= 0) { vezes[atual].classList.remove('on'); reanima(vezes[atual], 'foi'); }
      atual = k; q = 0;
      vezes[k].classList.remove('foi'); vezes[k].style.setProperty('--lado', k % 2 ? -1 : 1); reanima(vezes[k], 'on');
    }
    vez(Math.floor(rnd() * 8)); rotulo(); erro(d.aviso);
    return {
      codigo, erro,
      ocupado(sim) { liga = !!sim; envia.disabled = liga; r.classList.toggle('ligando', liga); rotulo(); },
      quadro(dt, t) {
        q += dt; triste -= dt;
        const b = bs[atual], c = corpos[atual], tom = ELENCO[atual], T = TONS[tom];
        if (triste > 0) { b.ao = 0; b.aw = 0.8; b.as = -1; b.aa = 0; b.asob = [0.4, -1.2, 0]; c.style.transform = ''; return b.anda(dt); }
        if (calmo()) { b.ao = 0.2; b.as = 1; return b.anda(dt); }
        if (q > 3.1 && !liga) vez((atual + 1) % 8);
        const fala = liga || (q > 0.35 && q < 2.3), a = fala ? Math.abs(sen(q * 8.5)) * (0.7 + 0.3 * sen(q * 2.9)) : 0;
        vezes[atual].style.setProperty('--amp', a.toFixed(3));
        posar(b, c, tom, a, t, q, dt);
        if (fala && a > T.limiar && t - ult > T.cada * 1.6) { ult = t; soltar(part, T.solta, a); }
      },
    };
  }

  /* ---------- SALA ---------- */
  const VAGA = '<svg viewBox="-104 -72 208 150" aria-hidden="true"><path d="M-86 -6C-60 -34 -38 -50 -19 -44Q0 -30 19 -44C38 -50 60 -34 86 -6C64 38 32 52 0 52S-64 38 -86 -6ZM-66 -5Q0 3 66 -5"/></svg>';
  function sala(r, d) {
    const rede = !!d.sala, dono = manda(d);
    r.classList.toggle('rede', rede);
    r.innerHTML = `${FUNDO}${GOELAO}
      ${rede ? `<header class="bo-cab"><h1 class="bo-marca">Boca a Boca</h1><button type="button" class="bo-leve" data-acao="sair">Sair</button></header>
      <button class="bo-chama" type="button" data-acao="copiar"><small>sala</small><b style="${tamanhos(tam(d.codigo, 5.6, 27), tam(d.codigo, 8, 28))}">${esc(d.codigo)}</b><span>${esc(d.link)}</span><i>convidar</i></button>`
      : LOGO}
      <div class="bo-lugares">${d.lugares.map(() => `<div class="bo-lugar">${VAGA}</div>`).join('')}</div>
      <p class="bo-conta"><b>0</b>/${d.max}</p>
      ${rede ? '' : '<form class="bo-entrar" data-form="entrar"><input name="nome" maxlength="9" placeholder="nome" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done" aria-label="Nome do jogador"><button type="submit">Entrar</button></form>'}
      ${dono ? cta('comecar', 'Começar') : esperando(d)}
      ${rede ? '' : '<button type="button" class="bo-leve" data-acao="voltar">Voltar</button>'}
      ${d.aviso ? `<p class="bo-aviso" role="status">${esc(d.aviso)}</p>` : ''}`;
    const lugares = $$('.bo-lugar', r), vivos = new Map(), link = $('[data-acao=copiar]', r);
    const liga = (k, on) => { const el = $('.bo-jog:not(.sai)', lugares[k]); if (el) { el.classList.toggle('caiu', !on); $('small', el).textContent = !on ? 'caiu' : el.dataset.eu ? 'você' : ''; } };
    return {
      senta(k, j, animar) {
        $$('.bo-jog', lugares[k]).forEach((x) => x.remove());
        const eu = rede && d.eu === k, tira = dono && !eu, tag = tira ? 'button' : 'div';
        const b = boca(k), el = h(`<${tag} class="bo-jog k${k}${animar ? ' entra' : ''}"${tira ? ` type="button" data-tira="${k}" aria-label="Tirar ${esc(j.nome)}"` : ''}${eu ? ' data-eu="1"' : ''} style="--d:${-k * 0.6}s"><span class="bo-boia"></span><b>${esc(j.nome)}</b><small></small>${tira ? '<i class="bo-x" aria-hidden="true">×</i>' : ''}</${tag}>`);
        $('.bo-boia', el).appendChild(b.el); b.ble = animar ? 0.8 : 0;
        lugares[k].appendChild(el); lugares[k].classList.add('cheio'); vivos.set(k, b); liga(k, j.on !== false);
      },
      sai(k) {
        const el = $('.bo-jog:not(.sai)', lugares[k]); if (!el) return;
        vivos.delete(k); lugares[k].classList.remove('cheio'); el.removeAttribute('data-tira'); el.classList.remove('entra'); el.classList.add('sai');
        setTimeout(() => el.remove(), 380);
      },
      liga,
      conta(n) { $('.bo-conta b', r).textContent = n; r.classList.toggle('pronta', n >= d.min); },
      copiado(sim) { if (!link) return; link.classList.toggle('ok', !!sim); $('i', link).textContent = sim ? 'copiado' : 'convidar'; },
      quadro(dt, t) { vivos.forEach((b, k) => { if ($('.caiu', lugares[k])) { b.ao = 0; b.aw = 0.85; b.as = -1; b.anda(dt); } else tagarela(b, dt, t); }); },
    };
  }

  /* ---------- AGUARDE: quem terminou ganha cor e um visto; quem falta é só o contorno, mastigando ---------- */
  const VISTO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4.5 4.5 9-10"/></svg>';
  function aguarde(r, d) {
    const fazendo = { gravar: 'gravando', palpite: 'escrevendo', voto: 'votando' }[d.motivo] || 'falta';
    r.innerHTML = `${FUNDO}${GOELAO}
      <header class="bo-cab"><span class="bo-num">${{ gravar: 'gravação', palpite: 'palpites', voto: 'votos' }[d.motivo] || ''}</span><span class="bo-num prontos"></span></header>
      <h2 class="bo-tit" role="status"></h2><div class="bo-turma"></div>
      ${manda(d) ? cta('seguir', 'Seguir sem esperar') : `<p class="bo-esp"><b>${esc(d.quemManda || 'O dono')}</b> pode seguir sem esperar</p>`}`;
    const turma = $('.bo-turma', r), tit = $('.bo-tit', r), vivos = new Map();
    function atualiza(js) {
      const falta = js.filter((j) => !j.pronto).length, txt = !falta ? 'Todos prontos' : falta === 1 ? 'Falta 1' : 'Faltam ' + falta;
      $('.prontos', r).textContent = `${js.length - falta}/${js.length}`;
      if (tit.textContent !== txt) { tit.textContent = txt; reanima(tit, 'pop'); }
      turma.classList.toggle('muitos', js.length > 4); turma.classList.toggle('lotada', js.length > 6);
      vivos.forEach((v, k) => { if (!js.some((j) => j.k === k)) { v.el.remove(); vivos.delete(k); } });
      js.forEach((j) => {
        let v = vivos.get(j.k);
        if (!v) {
          const b = boca(j.k), el = h(`<div class="bo-um k${j.k}"><span class="bo-bb"></span><i class="bo-visto">${VISTO}</i><b></b><small></small></div>`);
          $('.bo-bb', el).appendChild(b.el); v = { b, el, novo: true }; vivos.set(j.k, v); turma.appendChild(el);
        }
        if (j.pronto && !v.pronto && !v.novo) { v.b.ble = 0.7; reanima(v.el, 'acabou'); }
        v.novo = false; v.pronto = j.pronto; v.on = j.on !== false;
        v.el.classList.toggle('pronto', !!j.pronto); v.el.classList.toggle('caiu', !v.on);
        $('b', v.el).textContent = j.k === d.eu ? 'você' : j.nome;
        $('small', v.el).textContent = !v.on ? 'caiu' : j.pronto ? 'pronto' : fazendo;
      });
    }
    atualiza(d.jogadores);
    return {
      atualiza,
      quadro(dt, t) {
        vivos.forEach(({ b, pronto, on }) => {
          if (b.ble > 0) return tagarela(b, dt, t);
          b.al = BOCAS[b.k].lingua || 0; b.aa = 0;
          if (!on) { b.ao = 0; b.aw = 0.85; b.as = -1; }
          else if (pronto) { b.ao = 0.16; b.aw = 1.03; b.as = 1; }
          else { b.ao = calmo() ? 0.05 : 0.12 + 0.14 * sen(t * 6 + b.k); b.aw = calmo() ? 1 : 0.92 + 0.08 * sen(t * 5 + b.k * 2); b.as = 0.2; }
          b.anda(dt);
        });
      },
    };
  }

  /* ---------- SEM MICROFONE ---------- */
  function semmic(r, d) {
    r.innerHTML = `${FUNDO}<div class="bo-meio"><div class="bo-calada"><i></i><i></i></div><h2 class="bo-tit">Sem microfone</h2><p class="bo-txt">${esc(d.texto)}</p></div>
      ${cta('falsa', 'Usar voz de mentira')}<button type="button" class="bo-leve" data-acao="voltar">Voltar</button>`;
    const b = boca(null).fixa(0, 0.95, -0.4); $('.bo-calada', r).prepend(b.el);
    return { quadro(dt, t) { const f = sen(t * 1.3) > 0.55 && !calmo(); b.ao = f ? 0.12 * Math.abs(sen(t * 19)) : 0; b.aw = f ? 1.02 : 0.95; b.anda(dt); } };
  }

  /* ---------- PASSE O CELULAR: o celular inteiro vira uma boca aberta com o nome dentro ---------- */
  function passe(r, d) {
    const j = d.jogador;
    r.classList.add('k' + j.k);
    r.innerHTML = `<div class="bo-goela" aria-hidden="true"><div class="bo-dentao">${[0, 1, 2, 3, 4, 5].map((n) => `<i style="--k:${Math.abs(n - 2.5)}"></i>`).join('')}</div><div class="bo-linguao"></div></div>
      <p class="bo-peq">passe o celular para</p><div class="bo-cara"></div>
      <h2 class="bo-nomao" style="${tamanhos(tam(j.nome, 8.4, 29.5), tam(j.nome, 14, 48))}">${esc(j.nome)}</h2>
      <span class="bo-etq">${{ gravar: 'hora de gravar', palpitar: 'hora do palpite', votar: 'hora do voto' }[d.motivo] || ''}</span>
      ${cta('peguei', 'Peguei')}`;
    const b = boca(j.k); b.ble = 0.5; $('.bo-cara', r).appendChild(b.el);
    return { quadro(dt, t) { tagarela(b, dt, t, 0.9); } };
  }

  /* ---------- TODO MUNDO JUNTO: as bocas em volta do celular ---------- */
  function junto(r, d) {
    const n = d.jogadores.length;
    r.innerHTML = `${FUNDO}${GOELAO}<div class="bo-volta${n < 5 ? ' poucos' : ''}">${d.jogadores.map((j, i) => { const a = (i / n) * Math.PI * 2 - Math.PI / (n === 4 ? 4 / 3 : 2); return `<span class="k${j.k}" style="left:${(50 + Math.cos(a) * 36).toFixed(1)}%;top:${(50 + sen(a) * (n === 3 && sen(a) > 0 ? 66 : 40)).toFixed(1)}%;--k:${i}"></span>`; }).join('')}
      <div class="bo-centro"><p class="bo-peq">celular no meio</p><h2>Todo <br>mundo</h2></div></div>${cta('junto', esc(d.botao))}`;
    const bs = $$('.bo-volta>span', r).map((s, i) => { const b = boca(d.jogadores[i].k); s.appendChild(b.el); return b; });
    return { quadro(dt, t) { bs.forEach((b) => tagarela(b, dt, t, 0.8)); } };
  }

  /* ---------- GRAVAÇÃO: a boca é o botão; a dentadura perde um dente a cada fatia do tempo ---------- */
  const NDENTES = 12;
  function gravar(r, d) {
    const j = d.jogador, p = d.pedaco, txt = p.txt.trim(), maior = txt.split(' ').reduce((m, w) => (w.length > m.length ? w : m), '');
    r.classList.add('k' + j.k); r.dataset.tom = p.tom;
    r.innerHTML = `${FUNDO}
      <header class="bo-cab">${quem(j)}<span class="bo-pts" aria-label="pedaço ${d.i + 1} de ${d.total}">${Array.from({ length: d.total }, (_, n) => `<i class="${n < d.i ? 'f' : n === d.i ? 'a' : ''}"></i>`).join('')}</span></header>
      <div class="bo-ler"><p class="bo-peq">leia em voz alta</p>
        <div class="bo-pedaco" style="${tamanhos(tam(txt, 9.6, 33), tam(maior, 11, 50))}">${txt.split(' ').map((w, n) => `<span style="--k:${n}">${esc(w)}</span>`).join(' ')}</div>
        <span class="bo-etq">${esc(p.tom)}</span></div>
      <div class="bo-dentadura" aria-hidden="true">${'<i></i>'.repeat(NDENTES)}</div>
      <button class="bo-rec" type="button" data-acao="rec" aria-label="Gravar"><span class="bo-bolha"></span><span class="bo-corpo"></span><span class="bo-part"></span></button>
      <div class="bo-baixo"><p class="bo-acao"><span class="p"><i class="bo-al">toque</i><i class="bo-la">clique</i> e fale</span><span class="g">${virgula(d.dur)}</span><span class="v">não ouvi, fale de novo</span></p>
        <div class="bo-bts"><button type="button" data-acao="ouvir">Ouvir</button><button type="button" data-acao="denovo">De novo</button><button type="button" class="pri" data-acao="proximo">${d.ultimo ? 'Pronto' : 'Próximo'}</button></div></div>`;
    const b = boca(j.k, { palco: true }), corpo = $('.bo-corpo', r), ds = $$('.bo-dentadura i', r), conta = $('.bo-acao .g', r), rec = $('.bo-rec', r), part = $('.bo-part', r), T = TONS[p.tom] || COMUM;
    corpo.appendChild(b.el);
    let est = 'pronto', faltam = NDENTES, q = 0, ult = 0;
    const poeDentes = (n) => { if (n === faltam) return; faltam = n; ds.forEach((x, i) => x.classList.toggle('foi', i >= n)); };
    return {
      estado(e) {
        est = e; q = 0; rec.style.setProperty('--amp', 0); corpo.style.transform = '';
        poeDentes(e === 'pronto' || e === 'gravando' ? NDENTES : e === 'vazio' ? NDENTES : 0);
        if (e !== 'gravando') conta.textContent = virgula(d.dur);
      },
      quadro(dt, t, s) {
        if (est === 'gravando') {
          q += dt; const a = prende(s.amp || 0, 0, 1);
          posar(b, corpo, p.tom, a, t, q, dt);
          rec.style.setProperty('--amp', a.toFixed(3));
          poeDentes(prende(Math.ceil(s.resta / d.dur * NDENTES), 0, NDENTES)); conta.textContent = virgula(s.resta);
          if (T.solta && a > T.limiar && t - ult > T.cada) { ult = t; soltar(part, T.solta, a); }
          return;
        }
        const pose = T.corpo(0, t, 0);
        b.asob = pose.sob; b.aa = 0; b.al = BOCAS[j.k].lingua || 0;
        if (est === 'feito') { b.ao = 0.22; b.aw = 1.06; b.as = 1; b.asob = [0.5, -0.2, 0]; }
        else if (est === 'vazio') { b.ao = 0; b.aw = 0.8; b.as = -0.8; b.asob = [0.4, -1, 0]; }
        else { b.ao = calmo() ? 0.1 : 0.1 + 0.1 * Math.max(0, sen(t * 3)); b.aw = pose.w; b.as = pose.s; b.aa = pose.c || 0; }
        b.anda(dt);
      },
    };
  }

  /* ---------- A FITA: um bocão por vez, e as falas saindo dele ---------- */
  // pinta cada letra da frase com a cor de quem a falou, inclusive no meio da palavra
  function costura(texto, pedacos) {
    const donos = []; pedacos.forEach((p) => { for (const c of p.txt) if (c.trim()) donos.push(p.jogador.k); });
    if (donos.length !== [...texto.replace(/\s/g, '')].length) return esc(texto);
    let n = 0;
    return texto.trim().split(/\s+/).map((w, i) => {
      let s = '', ant = null;
      for (const c of w) { const k = donos[n++]; if (k !== ant) { s += (ant == null ? '' : '</b>') + `<b class="k${k}">`; ant = k; } s += esc(c); }
      return `<span style="--k:${i}">${s}</b></span>`;
    }).join(' ');
  }
  function fita(r, d) {
    const n = d.pedacos.length, np = d.palpites ? d.palpites.length : 0;
    const letras = d.cego ? 0 : d.pedacos.reduce((s, p) => s + p.txt.trim().length + 2.4, 0);
    r.dataset.cego = d.cego ? 1 : 0; if (!r.dataset.fase) r.dataset.fase = 'entrada';
    r.classList.toggle('muitos', np > 5);
    r.innerHTML = `${FUNDO}<div class="bo-tinta" aria-hidden="true"></div><div class="bo-tinta" aria-hidden="true"></div><div class="bo-breu" aria-hidden="true"></div>
      <header class="bo-cab"><span class="bo-num">rodada ${d.rodada + 1} · frase ${d.frase + 1}/${d.total}</span><span class="bo-modo">${d.cego ? 'às cegas' : 'revelada'}</span></header>
      <div class="bo-fala"><b class="bo-nome"></b><span class="bo-etq"></span></div>
      <div class="bo-palco">
        <div class="bo-coro${d.elenco.length > (d.cego ? 4 : 2) ? ' muitos' : ''}">${d.elenco.map((j, i) => `<span class="k${j.k}" style="--k:${i}"><i></i><b>${esc(j.nome)}</b></span>`).join('')}</div>
        ${d.pedacos.map((p) => `<div class="bo-vez k${p.jogador.k}" data-tom="${esc(p.tom)}"><div class="bo-corpo"></div></div>`).join('')}
        <div class="bo-part"></div>
        ${d.fora ? `<span class="bo-fora k${d.fora.k}">de fora: <b>${esc(d.fora.nome)}</b></span>` : ''}
      </div>
      <div class="bo-falas" style="--f:${d.cego ? 2.7 : Math.min(3.5, 3.5 * Math.sqrt(40 / letras)).toFixed(2)}em">${d.pedacos.map((p) => `<span class="bo-pc k${p.jogador.k}">${d.cego ? Array(prende(Math.round((p.fim - p.ini) / 0.7), 1, 2)).fill('blá').join(' ') : esc(p.txt.trim())}</span>`).join('')}</div>
      ${d.cego ? '' : `<p class="bo-frase" style="${tamanhos(prende(4.4 * Math.sqrt(34 / d.texto.length), 2.6, np > 5 ? 3.1 : 4.6).toFixed(2) + 'em', Math.max(Math.min(8.4, 172 / d.texto.length), Math.min(5, 310 / d.texto.length)).toFixed(2) + 'em')}">${costura(d.texto, d.pedacos)}</p>
      <div class="bo-palps">${d.palpites.map((x, i) => `<div class="bo-pl k${x.jogador.k}" style="--k:${i}">${mini(x.jogador.k, x.pts ? 0.3 : 0.02, x.pts ? 1 : -0.6)}<div><b>${esc(x.jogador.nome)}${x.mult > 1 ? '<small>de fora 2×</small>' : ''}</b><span>${x.palavras.length ? x.palavras.map((w) => (w.ok ? `<mark>${esc(w.txt)}</mark>` : `<s>${esc(w.txt)}</s>`)).join(' ') : '<s>nada</s>'}</span></div><em>+${x.pts}</em></div>`).join('')}</div>`}
      <div class="bo-lambida" aria-hidden="true">${mini(null, 0.42, 0.2)}<div class="bo-trilho">${d.pedacos.map((p, i) => `<i class="k${p.jogador.k}" style="flex:${Math.max(0.05, (i + 1 < n ? d.pedacos[i + 1].ini : d.dur) - (i ? p.ini : 0)).toFixed(3)}"></i>`).join('')}<b></b></div></div>
      <div class="bo-bts">${manda(d) ? '<button type="button" data-acao="denovo">De novo</button>' : ''}${d.cego ? '' : '<button type="button" data-acao="baixar">Baixar</button>'}${manda(d) ? `<button type="button" class="pri" data-acao="proxima">${esc(d.botao)}</button>` : esperando(d)}</div>`;
    const vezes = $$('.bo-vez', r), corpos = vezes.map((v) => $('.bo-corpo', v)), bs = d.pedacos.map((p, i) => { const b = boca(p.jogador.k, { palco: true }); corpos[i].appendChild(b.el); return b; });
    const coro = $$('.bo-coro i', r).map((i, n2) => { const b = boca(d.elenco[n2].k); i.appendChild(b.el); return b; });
    const nome = $('.bo-nome', r), etq = $('.bo-fala .bo-etq', r), pcs = $$('.bo-pc', r), part = $('.bo-part', r), lingua = $('.bo-trilho b', r), [velha, nova] = $$('.bo-tinta', r), palco = $('.bo-palco', r);
    let atual = -1, fase = '', ult = 0, q = 0, riso = 0, janela = '';
    const poeNome = (txt, max) => { nome.textContent = txt; nome.style.fontSize = tam(txt, max, 31); nome.style.setProperty('--fl', tam(txt, 11, 52)); };
    const letreiro = (txt) => { poeNome(txt, 5.4); nome.className = 'bo-nome'; etq.textContent = ''; reanima(nome, 'pop'); };
    const lambe = (x) => { lingua.style.transform = `translateX(${(-100 + 100 * prende(x, 0, 1)).toFixed(2)}%)`; };
    function vez(i) {
      if (i === atual) return;
      if (atual >= 0 && vezes[atual]) { vezes[atual].classList.remove('on'); reanima(vezes[atual], 'foi'); }
      atual = i; q = 0;
      if (i < 0) { r.dataset.tom = ''; return; }
      const p = d.pedacos[i], v = vezes[i], T = TONS[p.tom] || COMUM, pose = T.corpo(0, 0, 0);
      r.dataset.tom = p.tom;
      bs[i].fixa(0, pose.w, pose.s); bs[i].sob = pose.sob.slice(); bs[i].vo = 9; corpos[i].style.transform = '';
      v.classList.remove('foi'); v.style.setProperty('--lado', i % 2 ? -1 : 1); reanima(v, 'on');
      poeNome(p.jogador.nome, 5.8); nome.className = 'bo-nome k' + p.jogador.k; reanima(nome, 'pop');
      etq.textContent = p.tom; reanima(etq, 'pop');
      velha.className = nova.className.replace('jorra', 'fica'); nova.className = 'bo-tinta k' + p.jogador.k; reanima(nova, 'jorra'); // a cor nova jorra por cima da anterior
      pcs.forEach((el, k) => { el.classList.toggle('ja', k < i); el.classList.toggle('agora', k === i); });
    }
    function limpa() {
      vezes.forEach((v) => v.classList.remove('on', 'foi')); pcs.forEach((el) => el.classList.remove('ja', 'agora'));
      atual = -1; ult = 0; part.textContent = ''; velha.className = nova.className = 'bo-tinta'; r.dataset.tom = ''; palco.style.setProperty('--amp', 0); r.style.setProperty('--amp', 0); lambe(0);
    }
    // sala cheia e palpites compridos: a letra da lista diminui até caber sem rolar (de novo, se a janela mudar)
    const medida = () => document.body.dataset.forma + innerWidth + 'x' + innerHeight;
    function encaixa() {
      const l = $('.bo-palps', r); if (!l || np <= 5) return; janela = medida();
      for (let e = 1; e >= 0.74; e -= 0.04) { l.style.fontSize = e.toFixed(2) + 'em'; if (l.scrollHeight <= l.clientHeight + 1) break; }
    }
    function poeFase(f) {
      const deNovo = f === 'tocando' && fase !== 'entrada'; fase = f;
      if (f === 'entrada') { limpa(); letreiro(d.cego ? 'escutem' : 'a frase era'); }
      else if (f === 'tocando') { limpa(); if (deNovo) letreiro(d.cego ? 'escutem' : 'a frase era'); }
      else {
        limpa(); lambe(1); riso = 2.2; if (f === 'fim') encaixa(); pcs.forEach((el) => el.classList.add('ja'));
        if (f === 'pergunta') letreiro('adivinhem!');
        else if (np <= 5) { const v = vezes[n - 1]; v.style.setProperty('--lado', 1); v.classList.add('on'); corpos[n - 1].style.transform = ''; }
      }
    }
    poeFase('entrada');
    return {
      fase: poeFase, pedaco: vez,
      quadro(dt, t, s) {
        if (fase === 'entrada' || fase === 'pergunta') return coro.forEach((b) => tagarela(b, dt, t, fase === 'entrada' ? 0.1 : 0.7));
        if (fase === 'fim') {
          if (np > 5) { if (janela !== medida()) encaixa(); return; }
          const b = bs[n - 1]; riso -= dt;
          b.ao = riso > 0 && !calmo() ? 0.35 + 0.35 * Math.abs(sen(t * 11)) : 0.25; b.aw = 1.05; b.as = 1; b.aa = 0; b.al = BOCAS[b.k].lingua || 0; b.asob = [0.7, -0.3, 0];
          return b.anda(dt);
        }
        if (fase !== 'tocando') return;
        lambe(s.pos / d.dur);
        if (s.atual !== atual && s.atual >= 0) vez(s.atual);
        if (atual < 0) return;
        q += dt;
        const a = prende(s.amp || 0, 0, 1), T = TONS[d.pedacos[atual].tom] || COMUM;
        posar(bs[atual], corpos[atual], d.pedacos[atual].tom, a, t, q, dt);
        r.style.setProperty('--amp', a.toFixed(3));
        if (T.solta && a > T.limiar && t - ult > T.cada) { ult = t; soltar(part, T.solta, a); }
      },
    };
  }

  /* ---------- PALPITE ---------- */
  function palpite(r, d) {
    r.classList.add('k' + d.jogador.k);
    r.innerHTML = `${FUNDO}
      <header class="bo-cab">${quem(d.jogador)}<span class="bo-num">frase ${d.i + 1}/${d.total}</span></header>
      ${d.deFora ? '<span class="bo-etq">de fora: vale 2×</span>' : ''}
      <form class="bo-balao" data-form="palpite"><label for="bo-palpite">a frase</label><input id="bo-palpite" name="palpite" type="text" maxlength="90" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" placeholder="escreva o que ouviu"></form>
      <button type="button" class="bo-ouve" data-acao="ouvir"><span class="bo-bolha"></span><span class="bo-corpo"></span><b><i class="a">${BICO}Ouvir</i><i class="b">${BICO}Parar</i></b></button>
      ${cta('proximo', d.ultimo ? 'Pronto' : 'Próxima')}`;
    const b = boca(d.jogador.k), bt = $('.bo-ouve', r); $('.bo-corpo', r).appendChild(b.el);
    return {
      tocando(sim) { bt.classList.toggle('on', !!sim); bt.style.setProperty('--amp', 0); },
      quadro(dt, t, s) { const a = s.tocando ? prende(s.amp || 0, 0, 1) : 0; b.ao = s.tocando ? a : 0.05; b.aw = 1 - a * 0.1; b.as = s.tocando ? 0.2 : 0.8; bt.style.setProperty('--amp', a.toFixed(3)); b.anda(dt); },
    };
  }

  /* ---------- PLACAR: a barra é a língua de cada um ---------- */
  function placar(r, d) {
    r.innerHTML = `${FUNDO}
      <header class="bo-cab"><h2 class="bo-tit">Placar</h2><span class="bo-num">rodada ${d.rodada + 1}/${d.rodadas}</span></header>
      <div class="bo-linhas">${d.linhas.map((l, i) => `<div class="bo-lin k${l.jogador.k}" style="--k:${i};--w:${(l.frac * 100).toFixed(1)}%"><span class="bo-lb"></span><div><b>${esc(l.jogador.nome)}</b><i><u></u></i></div><em>${l.pontos}</em><small>+${l.ganho}</small></div>`).join('')}</div>
      ${manda(d) ? cta('seguir', esc(d.botao)) : esperando(d)}`;
    const bs = $$('.bo-lb', r).map((s, i) => { const b = boca(d.linhas[i].jogador.k); s.appendChild(b.el); return b; });
    return { quadro(dt, t) { bs.forEach((b, i) => { if (i === 0) return tagarela(b, dt, t, 0.9); const g = d.linhas[i].ganho > 0; b.ao = g ? 0.16 : 0; b.as = g ? 0.9 : -0.5; b.anda(dt); }); } };
  }

  /* ---------- VOTO: a escolhida ganha um beijo ---------- */
  const BEIJO = `<span class="bo-beijo" aria-hidden="true">${mini(null, 0.05, 0.5)}</span>`;
  const play = (i, sem) => `<button type="button" class="bo-play" data-toca="${i}" aria-label="Ouvir"${sem ? ' disabled' : ''}>${BICO}</button>`;
  function voto(r, d) {
    r.classList.add('k' + d.jogador.k);
    r.innerHTML = `${FUNDO}
      <header class="bo-cab">${quem(d.jogador)}<span class="bo-num">voto</span></header><h2 class="bo-tit">A mais engraçada</h2>
      <div class="bo-lista">${d.fitas.map((f) => `<div class="bo-ft">${play(f.i)}<button type="button" class="bo-esc" data-fita="${f.i}" aria-pressed="false"><span>${esc(f.texto)}</span>${BEIJO}</button></div>`).join('')}</div>
      ${cta('votar', 'Votar')}`;
    return {
      escolhe(i) { $$('[data-fita]', r).forEach((b) => { const sim = Number(b.dataset.fita) === i; b.setAttribute('aria-pressed', sim); b.parentNode.classList.toggle('on', sim); }); },
      tocando: marcaTocando(r),
    };
  }

  /* ---------- FIM ---------- */
  function final(r, d) {
    const nomes = d.campeoes.map((j) => j.nome).join(d.campeoes.length > 2 ? ', ' : ' e '), nc = d.campeoes.length, mudo = (f) => !!d.sala && !f.tem; // mudo: este aparelho não tem o áudio
    r.classList.add('k' + d.campeoes[0].k);
    r.innerHTML = `${FUNDO}
      <div class="bo-campeao${nc > 1 ? ' varios' : ''}"><div class="bo-bcs" style="--n:${Math.min(nc, 4)}">${d.campeoes.map((j) => `<span class="k${j.k}"></span>`).join('')}</div>
        <div><small>${d.empate ? 'empate' : 'ganhou'}</small><b style="${nc > 1 ? tamanhos(tam(nomes, 3.4, nomes.length > 22 ? 56 : 30), tam(nomes, 6.4, nomes.length > 22 ? 104 : 54)) : tamanhos(tam(nomes, 5, 17.5), tam(nomes, 11, 54))}">${esc(nomes)}</b><em>${d.pontos} ${d.pontos === 1 ? 'ponto' : 'pontos'}</em></div></div>
      ${d.resto.length ? `<div class="bo-resto">${d.resto.map((x) => `<span class="k${x.jogador.k}"><b>${esc(x.jogador.nome)}</b>${x.pontos}</span>`).join('')}</div>` : ''}
      <div class="bo-lista">${d.fitas.map((f) => `<div class="bo-ft${f.melhor ? ' melhor' : ''}">${play(f.i, mudo(f))}<div class="bo-esc"><span>${esc(f.texto)}</span>${f.melhor ? `<small>mais engraçada · ${f.votos} ${f.votos === 1 ? 'voto' : 'votos'}</small>` : ''}</div>${f.melhor ? BEIJO : ''}<button type="button" class="bo-play vaz" data-baixa="${f.i}" aria-label="Baixar"${mudo(f) ? ' disabled' : ''}>${DESCE}</button></div>`).join('')}</div>
      ${d.sala ? `<div class="bo-bts"><button type="button" data-acao="apagar">Sair</button>${manda(d) ? '<button type="button" class="pri" data-acao="denovo">Jogar de novo</button>' : esperando(d)}</div>` : cta('apagar', 'Apagar áudios')}`;
    const bs = $$('.bo-bcs span', r).map((s, i) => { const b = boca(d.campeoes[i].k); b.ble = 0.9; s.appendChild(b.el); return b; });
    return { tocando: marcaTocando(r), quadro(dt, t) { bs.forEach((b) => tagarela(b, dt, t, 1)); } };
  }

  /* ---------- ESPERA ---------- */
  function espera(r, d) {
    r.innerHTML = `${FUNDO}<div class="bo-meio"><div class="bo-cara"></div><p class="bo-peq">${esc(d.texto)}</p></div>`;
    const b = boca(null); $('.bo-cara', r).appendChild(b.el);
    return { quadro(dt, t) { b.ao = 0.02; b.aw = calmo() ? 1 : 0.9 + 0.13 * sen(t * 7); b.as = 0.4; b.aa = calmo() ? 0 : sen(t * 3.5) * 0.8; b.anda(dt); } }; // mastigando
  }

  window.Peles = window.Peles || {};
  window.Peles.bocao = {
    nome: 'Bocão',
    fundo: { claro: '#ffe15a', escuro: '#2b0a20' },
    telas: { inicio, sala, aguarde, semmic, passe, junto, gravar, fita, palpite, placar, voto, final, espera },
  };
})();
