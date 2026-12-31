/* Frases do jogo, lidas de dados/frases.json (a mesma fonte do servidor; o formato está em dados/LEIA.md).
   O número dentro da frase marca um corte e a sua importância: com 4 pedaços valem os cortes 1 a 3, com 5 os cortes 1 a 4... */
(function (raiz) {
  'use strict';
  // CURTAS: até 5 pedaços (salas de 3 a 6 pessoas). LONGAS: até 7 (salas de 7 e 8).
  const CURTAS = [], LONGAS = [], api = { CURTAS, LONGAS, pedacosPor, cortar, sortear, pronto: null };
  const encher = (b) => { CURTAS.push(...b.curtas); LONGAS.push(...b.longas); };

  // quantos pedaços tem cada frase numa sala de n pessoas
  function pedacosPor(n) { return n <= 5 ? 4 : n - 1; }

  // corta uma frase marcada em p pedaços
  function cortar(marcada, p) {
    const partes = marcada.split(/(\d)/), pedacos = [];
    let atual = partes[0];
    for (let k = 1; k < partes.length; k += 2) {
      if (Number(partes[k]) <= p - 1) { pedacos.push(atual); atual = partes[k + 1]; } else atual += partes[k + 1];
    }
    pedacos.push(atual);
    return { texto: marcada.replace(/\d/g, ''), pedacos: pedacos.map((s) => s.trim()) };
  }

  // sorteia as frases de uma partida: [rodada][frase] -> {texto, pedacos}
  function sortear(n, rodadas, rnd) {
    const p = pedacosPor(n), banco = (p <= 5 ? CURTAS : LONGAS).slice();
    for (let i = banco.length - 1; i > 0; i--) { const k = Math.floor(rnd() * (i + 1)); [banco[i], banco[k]] = [banco[k], banco[i]]; }
    return Array.from({ length: rodadas }, (_, r) => Array.from({ length: n }, (_, f) => cortar(banco[r * n + f], p)));
  }

  if (typeof module !== 'undefined') { encher(require('../dados/frases.json')); module.exports = api; return; }
  raiz.Frases = api;
  // pronto: promessa que diz se as frases chegaram (só o modo de um celular só precisa delas)
  const url = new URL('../dados/frases.json', document.currentScript.src);
  api.pronto = fetch(url).then((r) => { if (!r.ok) throw new Error(); return r.json(); }).then((b) => { encher(b); return true; }).catch(() => false);
})(this);
