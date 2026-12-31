/* Áudio do jogo: microfone, corte do silêncio, emenda dos pedaços, formato da rede e arquivo WAV.
   As gravações ficam só na memória da página; no modo sala os pedaços passam pelo servidor, que também não grava nada. */
(function (raiz) {
  'use strict';
  const CAPTADOR = raiz.document && new URL('captador.js', document.currentScript.src).href;
  const REDE = 16000, TETO = 3; // na rede: PCM 16 bits mono, 16 kHz, até 3 s por pedaço
  let ctx = null, fluxo = null, fonte = null, no = null, mudo = null, coleta = null, moduloOk = false, parar = null, abrindo = null;

  /* aparar(amostras, sr) -> { vazio } ou { amostras, ini, fim, total }
     Mede o volume a cada 10 ms, acha onde a fala começa e termina e joga fora o silêncio das pontas.
     Um estalo curto (o toque na tela) não conta como fala: precisa de 30 ms seguidos acima do limiar. */
  function aparar(x, sr) {
    const q = Math.round(sr * 0.01), nq = Math.floor(x.length / q);
    if (nq < 12) return { vazio: true };
    const e = new Float32Array(nq);
    for (let k = 0; k < nq; k++) { let s = 0; for (let i = k * q, f = i + q; i < f; i++) s += x[i] * x[i]; e[k] = Math.sqrt(s / q); }
    const ord = Array.from(e).sort((a, b) => a - b), chao = ord[Math.floor(nq * 0.15)], pico = ord[nq - 1];
    if (pico < 0.006 || pico < chao * 2.2) return { vazio: true };
    const lim = Math.max(0.004, Math.min(chao * 3, pico * 0.3), pico * 0.1);
    const firme = (k) => { let c = 0; for (let i = k; i < k + 5 && i < nq; i++) if (e[i] > lim) c++; return c >= 3; };
    let a = -1, b = -1;
    for (let k = 4; k < nq - 2; k++) if (e[k] > lim && firme(k)) { a = k; break; }
    for (let k = nq - 1; k >= 4; k--) if (e[k] > lim && firme(Math.max(0, k - 4))) { b = k; break; }
    if (a < 0 || b < a) return { vazio: true };
    const ini = Math.max(0, a * q - Math.round(sr * 0.05)), fim = Math.min(x.length, (b + 1) * q + Math.round(sr * 0.09));
    const out = x.slice(ini, fim);
    let max = 0; for (let i = 0; i < out.length; i++) { const v = Math.abs(out[i]); if (v > max) max = v; }
    const g = Math.min(8, 0.85 / (max || 1)), fi = Math.round(sr * 0.008), fo = Math.round(sr * 0.02);
    for (let i = 0; i < out.length; i++) out[i] *= g;
    for (let i = 0; i < fi && i < out.length; i++) out[i] *= i / fi;
    for (let i = 0; i < fo && i < out.length; i++) out[out.length - 1 - i] *= i / fo;
    return { vazio: false, amostras: out, ini: ini / sr, fim: fim / sr, total: x.length / sr };
  }

  // muda a taxa de amostragem (interpolação linear)
  function reamostrar(x, de, para) {
    if (de === para) return x;
    const n = Math.max(1, Math.round(x.length * para / de)), out = new Float32Array(n), passo = de / para;
    for (let i = 0; i < n; i++) { const p = i * passo, k = Math.floor(p), a = x[k] || 0, b = x[Math.min(x.length - 1, k + 1)] || 0; out[i] = a + (b - a) * (p - k); }
    return out;
  }

  /* paraRede(amostras, sr) -> ArrayBuffer com PCM 16 bits little-endian a 16 kHz
     Filtro passa-baixa (sinc com janela de Blackman) junto com a troca de taxa, para o agudo não virar chiado. */
  function paraRede(x, sr) {
    const passo = sr / REDE, fc = Math.min(1, REDE / sr) * 0.92, alcance = Math.ceil(16 / fc);
    const n = Math.max(1, Math.min(REDE * TETO, Math.round(x.length / passo))), out = new DataView(new ArrayBuffer(n * 2));
    const cortou = x.length / passo > n + 1, fim = REDE * 0.02;
    for (let i = 0; i < n; i++) {
      const p = i * passo, c = Math.floor(p); let s = 0, soma = 0;
      for (let k = c - alcance + 1; k <= c + alcance; k++) {
        const d = p - k, u = d / alcance, a = Math.PI * d * fc;
        if (Math.abs(u) >= 1) continue;
        const w = (a ? Math.sin(a) / a : 1) * (0.42 + 0.5 * Math.cos(Math.PI * u) + 0.08 * Math.cos(2 * Math.PI * u));
        soma += w; if (k >= 0 && k < x.length) s += x[k] * w;
      }
      let v = Math.max(-1, Math.min(1, s / soma)); if (cortou && n - i < fim) v *= (n - i) / fim;
      out.setInt16(i * 2, Math.round(v * 0x7fff), true);
    }
    return out.buffer;
  }
  function daRede(bytes) {
    const v = new DataView(bytes), out = new Float32Array(bytes.byteLength >> 1);
    for (let i = 0; i < out.length; i++) out[i] = v.getInt16(i * 2, true) / 0x8000;
    return { amostras: out, sr: REDE };
  }

  /* emendar(pecas [{amostras, sr}], sr, folga) -> { amostras, sr, marcas: [{ini, fim}], dur }
     Cola os pedaços já aparados, na ordem dada, com uma folga curta entre eles. Pedaço que falta vira silêncio. */
  function emendar(pecas, sr, folga) {
    folga = folga == null ? 0.06 : folga;
    const partes = pecas.map((p) => (p ? reamostrar(p.amostras, p.sr, sr) : new Float32Array(Math.round(sr * 0.4))));
    const marcas = []; let t = 0;
    partes.forEach((p) => { marcas.push({ ini: t / sr, fim: (t + p.length) / sr }); t += p.length + Math.round(folga * sr); });
    const out = new Float32Array(t);
    partes.forEach((p, k) => out.set(p, Math.round(marcas[k].ini * sr)));
    return { amostras: out, sr, marcas, dur: t / sr };
  }

  // WAV mono de 16 bits
  function wavBytes(x, sr) {
    const b = new ArrayBuffer(44 + x.length * 2), v = new DataView(b), txt = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    txt(0, 'RIFF'); v.setUint32(4, 36 + x.length * 2, true); txt(8, 'WAVE'); txt(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); txt(36, 'data'); v.setUint32(40, x.length * 2, true);
    for (let i = 0; i < x.length; i++) { const s = Math.max(-1, Math.min(1, x[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
    return b;
  }

  // sem AudioWorklet (navegador antigo, ou o arquivo não veio) usa o ScriptProcessor
  async function captador() {
    if (ctx.audioWorklet) try {
      if (!moduloOk) { await ctx.audioWorklet.addModule(CAPTADOR); moduloOk = true; }
      const n = new AudioWorkletNode(ctx, 'bb-cap', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' });
      n.port.onmessage = (ev) => { if (coleta) coleta(ev.data); };
      return n;
    } catch (e) { /* tenta o outro */ }
    const n = ctx.createScriptProcessor(2048, 1, 1);
    n.onaudioprocess = (ev) => { if (coleta) coleta(new Float32Array(ev.inputBuffer.getChannelData(0))); };
    return n;
  }
  async function abrirMic() {
    if (fluxo) return;
    Som.ligar();
    const f = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    try { no = await captador(); } catch (err) { f.getTracks().forEach((t) => t.stop()); throw err; }
    fluxo = f; fonte = ctx.createMediaStreamSource(f); mudo = ctx.createGain(); mudo.gain.value = 0;
    fonte.connect(no); no.connect(mudo); mudo.connect(ctx.destination);
  }

  const Som = {
    aparar, reamostrar, emendar, wavBytes, paraRede, daRede,
    get ctx() { return ctx; },
    ligar() {
      if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; ctx = new AC({ latencyHint: 'interactive' }); }
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
      return ctx;
    },
    podeMic() { return !!(window.isSecureContext && navigator.mediaDevices && navigator.mediaDevices.getUserMedia); },
    micAberto() { return !!fluxo; },
    abrirMic() { return abrindo || (abrindo = abrirMic().finally(() => { abrindo = null; })); },
    fecharMic() {
      if (!fluxo) return;
      if (parar) parar();
      fluxo.getTracks().forEach((t) => t.stop());
      try { fonte.disconnect(); no.disconnect(); mudo.disconnect(); } catch (e) { /* já estava solto */ }
      if (no.port) no.port.onmessage = null; else no.onaudioprocess = null;
      fluxo = fonte = no = mudo = null; coleta = null;
    },
    // grava por até "seg" segundos; aoNivel recebe o volume (0 a 1) de cada bloco
    gravar(seg, aoNivel) {
      return new Promise((res) => {
        const blocos = [], alvo = Math.round(seg * ctx.sampleRate); let n = 0, acabou = false;
        const fim = () => {
          if (acabou) return; acabou = true; coleta = null; parar = null; clearTimeout(guarda);
          const out = new Float32Array(n); let o = 0; for (const b of blocos) { out.set(b, o); o += b.length; }
          res(out);
        };
        const guarda = setTimeout(fim, seg * 1000 + 1500); // se o microfone não mandar nada, não trava a tela
        parar = fim;
        coleta = (b) => {
          blocos.push(b); n += b.length;
          if (aoNivel) { let s = 0; for (let i = 0; i < b.length; i++) s += b[i] * b[i]; aoNivel(Math.min(1, Math.sqrt(Math.sqrt(s / b.length) * 4))); }
          if (n >= alvo) fim();
        };
      });
    },
    pararGravacao() { if (parar) parar(); },
    bufferDe(p) { const b = new AudioBuffer({ length: Math.max(1, p.amostras.length), sampleRate: p.sr, numberOfChannels: 1 }); b.getChannelData(0).set(p.amostras); return b; },
    // junta os pedaços de uma frase: { buffer, amostras, sr, marcas, dur, env }
    montar(pecas, sr) {
      const m = emendar(pecas, sr || Som.ligar().sampleRate);
      m.buffer = Som.bufferDe(m); m.env = raiz.Voz.envelope(m.buffer);
      return m;
    },
    /* Se o áudio ainda estiver suspenso (página recarregada, sem toque na tela), o relógio anda mudo e o som
       entra no ponto certo quando o navegador liberar. */
    tocar(buffer, aoFim) {
      Som.ligar();
      const dur = buffer.duration, p0 = performance.now() + 30; let s = null, t0 = 0, vivo = true, guarda = 0;
      const t = () => (s && ctx.state === 'running' ? ctx.currentTime - t0 : (performance.now() - p0) / 1000);
      const acaba = () => { ctx.removeEventListener('statechange', comeca); clearTimeout(guarda); vivo = false; if (s) { s.onended = null; try { s.stop(); } catch (e) { /* já parou */ } } };
      const fim = () => { if (!vivo) return; acaba(); if (aoFim) aoFim(); };
      const vigia = () => { const falta = s && ctx.state === 'running' ? dur - t() : 0; if (falta > 0) guarda = setTimeout(vigia, falta * 1000 + 400); else fim(); };
      function comeca() {
        if (s || !vivo || ctx.state !== 'running') return;
        const x = (performance.now() - p0) / 1000, pos = x < 0.4 ? 0 : x; // um instante para o áudio ligar não corta o começo
        if (pos >= dur) return;
        s = ctx.createBufferSource(); s.buffer = buffer; s.connect(ctx.destination); s.onended = fim;
        t0 = ctx.currentTime + 0.03 - pos; s.start(ctx.currentTime + 0.03, pos);
      }
      ctx.addEventListener('statechange', comeca); comeca(); guarda = setTimeout(vigia, dur * 1000 + 400);
      return { t, parar() { if (vivo) acaba(); }, get vivo() { return vivo; } };
    },
    wav(m) { return new Blob([wavBytes(m.amostras, m.sr)], { type: 'audio/wav' }); },
  };

  if (typeof module !== 'undefined') module.exports = { aparar, reamostrar, emendar, wavBytes, paraRede, daRede }; else raiz.Som = Som;
})(this);
