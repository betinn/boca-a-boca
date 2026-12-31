/* Captação do microfone (AudioWorklet): manda cada bloco de amostras para nucleo/audio.js. */
class Captador extends AudioWorkletProcessor {
  process(entradas) { const c = entradas[0][0]; if (c) this.port.postMessage(c.slice(0)); return true; }
}
registerProcessor('bb-cap', Captador);
