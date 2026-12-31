/* Voz de mentira: transforma um pedaço de texto num áudio "falado" por síntese de formantes.
   Serve para o modo demonstração e para o jogo (sem microfone). */
(function () {
  'use strict';
  const SR = 32000;

  // formantes aproximados das vogais do português (F1, F2, F3)
  const V = {
    a: [780, 1300, 2550], A: [620, 1250, 2500], E: [590, 1850, 2550], e: [430, 2050, 2650],
    i: [300, 2300, 3000], O: [580, 950, 2500], o: [420, 820, 2450], u: [320, 760, 2350],
  };
  const MAPA = { a: 'a', 'á': 'a', 'à': 'a', 'â': 'A', 'ã': 'A', e: 'e', 'é': 'E', 'ê': 'e', i: 'i', 'í': 'i',
    o: 'o', 'ó': 'O', 'ô': 'o', 'õ': 'o', u: 'u', 'ú': 'u', 'ü': 'u' };
  const BASE = { v: 0.13, n: 0.06, l: 0.05, p: 0.06, f: 0.08, _: 0.06 };

  const TONS = {
    'normal': { },
    'bravo': { pitch: 0.7, vel: 1.1, final: 0.8, rouco: 7, tremor: [28, 0.05], volume: 1 },
    'sussurrando': { sussurro: true, vel: 0.8, volume: 0.42 },
    'narrador de futebol': { pitch: 1.3, vel: 1.1, inicio: 0.95, final: 1.25, estica: 3.4, vib: [6, 0.035], grito: true },
    'robô': { onda: 'square', pitch: 0.85, vel: 0.85, degraus: [0, 5, 0, 7, 3, 0, 10], volume: 0.7 },
    'cantando ópera': { pitch: 1.45, vel: 0.6, estica: 2.2, vib: [5.5, 0.05], melodia: [0, 4, 7, 12, 7, 4] },
    'chorando': { pitch: 1.3, vel: 0.7, final: 0.72, vib: [4.5, 0.08], estica: 1.8 },
    'com sono': { pitch: 0.8, vel: 0.55, final: 0.6, estica: 2.2, volume: 0.7 },
    'fofoqueiro': { pitch: 1.25, vel: 1.5, final: 1.1, volume: 0.8 },
    'vilão de novela': { pitch: 0.62, vel: 0.7, final: 0.85, estica: 2, rouco: 2.5 },
  };

  function fonemas(txt) {
    const s = txt.toLowerCase(), out = [];
    for (let k = 0; k < s.length; k++) {
      const c = s[k], d = s[k + 1] || '';
      if (MAPA[c]) { out.push({ t: 'v', f: V[MAPA[c]] }); continue; }
      if (c === ' ') { out.push({ t: '_' }); continue; }
      if (c === 'h') continue;
      const fraca = 'eéêií'.includes(d);
      if ((c === 'n' || c === 'l') && d === 'h') { out.push({ t: c === 'n' ? 'n' : 'l' }); k++; }
      else if (c === 'c' && d === 'h') { out.push({ t: 'f', hz: 2600 }); k++; }
      else if (c === 'r' && d === 'r') { out.push({ t: 'f', hz: 1500, voz: true }); k++; }
      else if (c === 's' && d === 's') { out.push({ t: 'f', hz: 5200 }); k++; }
      else if (c === 'c' && fraca) out.push({ t: 'f', hz: 5200 });
      else if (c === 'g' && fraca) out.push({ t: 'f', hz: 2600, voz: true });
      else if ('mn'.includes(c)) out.push({ t: 'n' });
      else if ('lr'.includes(c)) out.push({ t: 'l' });
      else if ('ptckq'.includes(c)) out.push({ t: 'p' });
      else if ('bdg'.includes(c)) out.push({ t: 'p', voz: true });
      else if ('sçz'.includes(c)) out.push({ t: 'f', hz: 5200, voz: c === 'z' });
      else if ('xj'.includes(c)) out.push({ t: 'f', hz: 2600, voz: c === 'j' });
      else if ('fv'.includes(c)) out.push({ t: 'f', hz: 1700, voz: c === 'v', fraco: true });
    }
    return out;
  }

  function semente(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function sorteio(s) { return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

  /* render(texto, tom, {pitch}, {antes, depois}) -> Promise<{buffer, dur}>
     antes/depois: silêncio (com chiado leve) antes e depois da fala, em segundos. */
  async function render(txt, tom, voz, opc) {
    const T = TONS[tom] || TONS.normal; voz = voz || {}; opc = opc || {};
    const vel = T.vel || 1, fs = fonemas(txt);
    let ult = -1; fs.forEach((f, k) => { if (f.t === 'v') ult = k; });
    let t = 0.03 + (opc.antes || 0);
    const segs = fs.map((f, k) => {
      let d = BASE[f.t] / vel;
      if (f.t === 'v' && k === ult) d *= (T.estica || 1.3);
      const seg = Object.assign({ ini: t, dur: d }, f); t += d; return seg;
    });
    const fimFala = t, total = fimFala + 0.12 + (opc.depois || 0);
    const n = Math.ceil(total * SR);
    const ac = new OfflineAudioContext(1, n, SR);
    const rnd = sorteio(semente(txt + '|' + tom));

    const f0 = (voz.pitch || 160) * (T.pitch || 1);
    const osc = ac.createOscillator(); osc.type = T.onda || 'sawtooth';
    osc.frequency.setValueAtTime(f0 * (T.inicio || 1.05), 0);
    if (!T.degraus && !T.melodia) osc.frequency.linearRampToValueAtTime(f0 * (T.final || 0.9), fimFala);
    if (T.vib || T.tremor) {
      const [hz, prof] = T.vib || T.tremor;
      const lfo = ac.createOscillator(), g = ac.createGain();
      lfo.frequency.value = hz; g.gain.value = f0 * prof; lfo.connect(g); g.connect(osc.frequency); lfo.start();
    }

    const ruido = ac.createBufferSource(), rb = ac.createBuffer(1, n, SR), rd = rb.getChannelData(0);
    for (let k = 0; k < n; k++) rd[k] = rnd() * 2 - 1;
    ruido.buffer = rb;

    const mix = ac.createGain();
    const gv = ac.createGain(); gv.gain.value = 0;
    if (T.sussurro) { const pre = ac.createGain(); pre.gain.value = 2.4; ruido.connect(pre); pre.connect(gv); }
    else osc.connect(gv);
    const Fs = [0, 1, 2].map(j => {
      const b = ac.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = [5, 8, 9][j]; b.frequency.value = V.a[j];
      const g = ac.createGain(); g.gain.value = [1, 0.55, 0.22][j];
      gv.connect(b); b.connect(g); g.connect(mix); return b;
    });
    const ff = ac.createBiquadFilter(); ff.type = 'bandpass'; ff.Q.value = 0.9; ff.frequency.value = 4000;
    const gf = ac.createGain(); gf.gain.value = 0;
    ruido.connect(ff); ff.connect(gf); gf.connect(mix);

    let saida = mix;
    if (T.rouco) {
      const ws = ac.createWaveShaper(), c = new Float32Array(1024);
      for (let k = 0; k < 1024; k++) { const x = k / 511.5 - 1; c[k] = Math.tanh(x * T.rouco); }
      ws.curve = c; mix.connect(ws); saida = ws;
    }
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6500;
    saida.connect(lp); lp.connect(ac.destination);

    const formar = (F, quando) => Fs.forEach((b, j) => b.frequency.setTargetAtTime(F[j], quando, 0.014));
    let nv = 0;
    for (const s of segs) {
      if (s.t === 'v') {
        formar(s.f, s.ini); gv.gain.setTargetAtTime(1, s.ini, 0.012);
        if (T.degraus) osc.frequency.setValueAtTime(f0 * Math.pow(2, T.degraus[nv % T.degraus.length] / 12), s.ini);
        if (T.melodia) osc.frequency.setTargetAtTime(f0 * Math.pow(2, T.melodia[nv % T.melodia.length] / 12), s.ini, 0.03);
        nv++;
      } else if (s.t === 'n') { formar([270, 1100, 2300], s.ini); gv.gain.setTargetAtTime(0.38, s.ini, 0.01); }
      else if (s.t === 'l') { formar([380, 1350, 2500], s.ini); gv.gain.setTargetAtTime(0.4, s.ini, 0.008); }
      else if (s.t === 'p') {
        gv.gain.setTargetAtTime(s.voz ? 0.1 : 0, s.ini, 0.006);
        const tb = s.ini + s.dur - 0.014;
        ff.frequency.setValueAtTime(2600, s.ini);
        gf.gain.setTargetAtTime(0.55, tb, 0.003); gf.gain.setTargetAtTime(0, tb + 0.012, 0.006);
      } else if (s.t === 'f') {
        gv.gain.setTargetAtTime(s.voz ? 0.22 : 0, s.ini, 0.008);
        ff.frequency.setValueAtTime(s.hz, s.ini);
        gf.gain.setTargetAtTime(s.fraco ? 0.22 : 0.42, s.ini, 0.01); gf.gain.setTargetAtTime(0, s.ini + s.dur - 0.01, 0.01);
      } else { gv.gain.setTargetAtTime(0, s.ini, 0.02); }
    }
    if (T.grito && ult >= 0) osc.frequency.setTargetAtTime(f0 * 1.5, segs[ult].ini, 0.18);
    gv.gain.setTargetAtTime(0, fimFala, T.estica > 2 ? 0.05 : 0.03);

    osc.start(); ruido.start();
    const buffer = await ac.startRendering();
    const d = buffer.getChannelData(0);
    let pico = 0; for (let k = 0; k < d.length; k++) { const a = Math.abs(d[k]); if (a > pico) pico = a; }
    const g = pico ? 0.9 * (T.volume || 0.85) / pico : 1;
    const chiado = (opc.antes || opc.depois) ? 0.004 : 0;
    for (let k = 0; k < d.length; k++) d[k] = d[k] * g + (chiado ? (rnd() * 2 - 1) * chiado : 0);
    return { buffer, dur: buffer.duration };
  }

  /* emendar([AudioBuffer], folga) -> {buffer, marcas:[{ini, fim}]} */
  function emendar(buffers, folga) {
    folga = folga == null ? 0.07 : folga;
    const sr = buffers[0].sampleRate;
    let total = 0; const marcas = [];
    for (const b of buffers) { marcas.push({ ini: total, fim: total + b.duration }); total += b.duration + folga; }
    const out = new AudioBuffer({ length: Math.ceil(total * sr), sampleRate: sr, numberOfChannels: 1 });
    const d = out.getChannelData(0);
    buffers.forEach((b, k) => d.set(b.getChannelData(0), Math.floor(marcas[k].ini * sr)));
    return { buffer: out, marcas, dur: total };
  }

  /* envelope(buffer, passo) -> {dados: Float32Array 0..1, passo} */
  function envelope(buffer, passo) {
    passo = passo || 0.02;
    const d = buffer.getChannelData(0), w = Math.floor(passo * buffer.sampleRate);
    const out = new Float32Array(Math.ceil(d.length / w)); let max = 0;
    for (let k = 0; k < out.length; k++) {
      let s = 0; const a = k * w, b = Math.min(d.length, a + w);
      for (let j = a; j < b; j++) s += d[j] * d[j];
      out[k] = Math.sqrt(s / Math.max(1, b - a)); if (out[k] > max) max = out[k];
    }
    if (max) for (let k = 0; k < out.length; k++) out[k] = Math.sqrt(out[k] / max);
    return { dados: out, passo };
  }
  function nivel(env, t) {
    const x = t / env.passo, k = Math.floor(x);
    if (k < 0 || k >= env.dados.length) return 0;
    const a = env.dados[k], b = env.dados[Math.min(env.dados.length - 1, k + 1)];
    return a + (b - a) * (x - k);
  }

  window.Voz = { SR, TONS, render, emendar, envelope, nivel };
})();
