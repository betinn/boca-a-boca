/* Regras do jogo, sem tela: distribuição dos pedaços e pontuação. Roda no navegador e no Node (testes). */
(function (raiz) {
  'use strict';
  const pedacosPor = (n) => (n <= 5 ? 4 : n - 1);
  const embaralha = (a, rnd) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(rnd() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; } return a; };

  /* distribuir(n) -> { p, frases: [{ fora, donos: [jogador de cada pedaço, na ordem da frase] }] }
     n frases para n jogadores, todas com p pedaços. De 4 jogadores para cima, cada frase deixa um jogador
     de fora (cada jogador fica de fora de exatamente uma). Todo mundo que participa da frase grava pelo menos
     um pedaço, ninguém grava dois pedaços vizinhos e todos gravam a mesma quantidade na rodada. */
  function distribuir(n, rnd) {
    rnd = rnd || Math.random;
    const p = pedacosPor(n), perm = embaralha(Array.from({ length: n }, (_, i) => i), rnd), frases = [];
    for (let f = 0; f < n; f++) {
      const fora = n >= 4 ? perm[f] : null;
      const dentro = perm.filter((j) => j !== fora);
      const sacola = dentro.slice();
      // pedaços que sobram vão para quem está logo depois na roda: cada jogador repete o mesmo número de vezes
      for (let e = 0; e < p - dentro.length; e++) sacola.push(perm[(f + 1 + e) % n]);
      let donos, ok = false;
      for (let t = 0; t < 500 && !ok; t++) { donos = embaralha(sacola, rnd); ok = donos.every((d, k) => k === 0 || d !== donos[k - 1]); }
      if (!ok) throw new Error('não consegui distribuir');
      frases.push({ fora, donos });
    }
    return { p, frases };
  }

  // confere uma distribuição contra as regras; devolve a lista de problemas (vazia = tudo certo)
  function conferir(dist, n) {
    const erros = [], conta = new Array(n).fill(0), fora = new Array(n).fill(0);
    if (dist.frases.length !== n) erros.push('número de frases diferente do de jogadores');
    dist.frases.forEach((fr, f) => {
      if (fr.donos.length !== dist.p) erros.push(`frase ${f}: ${fr.donos.length} pedaços, esperava ${dist.p}`);
      fr.donos.forEach((d, k) => {
        conta[d]++;
        if (k && d === fr.donos[k - 1]) erros.push(`frase ${f}: jogador ${d} com pedaços vizinhos`);
        if (d === fr.fora) erros.push(`frase ${f}: jogador de fora gravou`);
      });
      const dentro = new Set(fr.donos);
      if (n >= 4) {
        if (fr.fora == null) erros.push(`frase ${f}: ninguém de fora`); else fora[fr.fora]++;
        if (dentro.size !== n - 1) erros.push(`frase ${f}: ${dentro.size} participantes, esperava ${n - 1}`);
      } else {
        if (fr.fora != null) erros.push(`frase ${f}: com 3 ninguém fica de fora`);
        if (dentro.size !== n) erros.push(`frase ${f}: alguém não gravou`);
      }
    });
    if (new Set(conta).size !== 1) erros.push('jogadores com quantidades diferentes: ' + conta.join(','));
    if (n >= 4 && fora.some((x) => x !== 1)) erros.push('alguém ficou de fora de mais (ou menos) de uma frase: ' + fora.join(','));
    return erros;
  }

  const limpar = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);

  /* pontuar(frase, palpite) -> { certas, total, marcadas }
     Um ponto por palavra da frase que aparece no palpite (sem ligar para acento, maiúscula ou ordem).
     Palavra repetida no palpite só conta quantas vezes ela existe na frase. */
  function pontuar(frase, palpite) {
    const resto = {}, alvo = limpar(frase);
    alvo.forEach((w) => { resto[w] = (resto[w] || 0) + 1; });
    let certas = 0;
    const marcadas = limpar(palpite).map((w) => { if (resto[w] > 0) { resto[w]--; certas++; return true; } return false; });
    return { certas, total: alvo.length, marcadas };
  }

  const api = { pedacosPor, distribuir, conferir, pontuar, limpar, PESO_DE_FORA: 2 };
  if (typeof module !== 'undefined') module.exports = api; else raiz.Regras = api;
})(this);
