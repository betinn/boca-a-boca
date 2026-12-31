/* Regras puras, em Node: banco de frases, corte em pedaços, distribuição e pontuação. */
const R = require('../nucleo/regras.js'), F = require('../nucleo/frases.js');
let falhas = 0; const ok = (c, m) => { if (!c) { falhas++; console.log('FALHA', m); } };
// banco de frases
for (const [nome, banco, max] of [['curtas', F.CURTAS, 4], ['longas', F.LONGAS, 6]]) {
  banco.forEach((m) => {
    const r = (m.match(/\d/g) || []).map(Number).sort().join('');
    ok(r === Array.from({ length: max }, (_, i) => i + 1).join(''), `${nome}: cortes errados em "${m}" (${r})`);
    for (let p = max; p <= max + 1; p++) {
      const c = F.cortar(m, p);
      ok(c.pedacos.length === p, `${m}: ${c.pedacos.length} pedaços para p=${p}`);
      ok(c.pedacos.every((x) => x.length >= 1 && x.length <= 20), `${m}: pedaço de tamanho ruim ${JSON.stringify(c.pedacos)}`);
      ok(c.pedacos.join('').replace(/ /g, '') === c.texto.replace(/ /g, ''), `${m}: pedaços não remontam`);
      ok(!c.pedacos.some((x) => /^(ç|nh|lh|rr|ss)/.test(x) || /(c[ei]|^[rs]?)$/.test(x) && x.length < 2), `${m}: pedaço ilegível ${JSON.stringify(c.pedacos)}`);
    }
  });
}
ok(new Set(F.CURTAS.map((m) => m.replace(/\d/g, ''))).size === F.CURTAS.length, 'curtas repetidas');
for (let n = 3; n <= 8; n++) {
  const p = F.pedacosPor(n), banco = p <= 5 ? F.CURTAS : F.LONGAS;
  ok(banco.length >= 3 * n, `banco pequeno para ${n} jogadores: ${banco.length} < ${3 * n}`);
  const s = F.sortear(n, 3, Math.random);
  ok(new Set(s.flat().map((x) => x.texto)).size === 3 * n, `frase repetida na partida de ${n}`);
  ok(s.flat().every((x) => x.pedacos.length === p), `pedaços errados na partida de ${n}`);
  // distribuição
  for (let t = 0; t < 3000; t++) { const d = R.distribuir(n); const e = R.conferir(d, n); if (e.length) { ok(false, `n=${n}: ${e.join('; ')}`); break; } }
  const d = R.distribuir(n);
  console.log(`n=${n} p=${d.p} cada um grava ${d.p} | ` + d.frases.map((f) => f.donos.join('') + (f.fora == null ? '' : `(fora ${f.fora})`)).join('  '));
}
// conferir pega erro de propósito
ok(R.conferir({ p: 4, frases: [{ fora: null, donos: [0, 0, 1, 2] }, { fora: null, donos: [0, 1, 2, 1] }, { fora: null, donos: [2, 1, 0, 2] }] }, 3).length > 0, 'conferir não pegou vizinhos');
// pontuação
const P = (f, g) => R.pontuar(f, g).certas;
ok(P('o jacaré vendeu pastel na lua', 'O Jacare vendeu pastel na LUA!') === 6, 'frase inteira');
ok(P('o jacaré vendeu pastel na lua', 'jacaré comeu pastel') === 2, 'duas palavras');
ok(P('o jacaré vendeu pastel na lua', 'lua lua lua') === 1, 'repetida conta uma');
ok(P('o jacaré vendeu pastel na lua', '') === 0, 'vazio');
ok(P('a batata chorou no casamento do alho', 'alho do casamento') === 3, 'fora de ordem');
ok(JSON.stringify(R.pontuar('a lua caiu', 'a rua caiu').marcadas) === '[true,false,true]', 'marcadas');
// os mesmos vetores que o servidor em Rust confere (dados/LEIA.md)
const V = require('../dados/vetores-regras.json'), igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
ok(V.pontuacao.length > 0 && V.cortes.length > 0, 'vetores vazios');
V.pontuacao.forEach((v) => {
  const r = R.pontuar(v.frase, v.palpite);
  ok(r.certas === v.certas && r.total === v.total && igual(r.marcadas, v.marcadas) && igual(R.limpar(v.palpite), v.palavras), `vetor de pontuação: "${v.frase}" / "${v.palpite}"`);
});
V.cortes.forEach((v) => { const c = F.cortar(v.marcada, v.p); ok(c.texto === v.texto && igual(c.pedacos, v.pedacos), `vetor de corte: "${v.marcada}" em ${v.p}: ${JSON.stringify(c.pedacos)}`); });
console.log(`vetores: ${V.pontuacao.length} de pontuação, ${V.cortes.length} de corte`);
console.log(falhas ? falhas + ' falha(s)' : 'regras e frases: tudo certo');
process.exitCode = falhas ? 1 : 0;
