/* Peças comuns dos testes de tela. Dependem só do que temas/CONTRATO.md garante.
   Para conferir o jogo sem conhecer as classes de nenhum tema, registramos os dados que o núcleo entrega
   à pele a cada tela montada (window.__bb), além de olhar o texto que apareceu em #palco. */
const { chromium } = require('playwright-core');
const servidor = require('../ferramentas/servidor.js'), fala = require('./fala-wav.js');

const TEMAS = ['radio', 'bocao'], MODOS = ['claro', 'escuro'];
const NOMES = ['Bia', 'Caio', 'Duda', 'Léo', 'Malu', 'Nico', 'Rafa', 'Tetê'];

// aceita "bocao escuro 4" em qualquer ordem, ou BB_TEMA, BB_MODO e BB_JOGADORES
function opcoes() {
  const o = { tema: process.env.BB_TEMA || 'radio', modo: process.env.BB_MODO || 'claro', n: Number(process.env.BB_JOGADORES || 3) };
  for (const a of process.argv.slice(2)) {
    if (TEMAS.includes(a)) o.tema = a; else if (MODOS.includes(a)) o.modo = a; else if (/^\d+$/.test(a)) o.n = Number(a);
    else throw new Error('argumento desconhecido: ' + a);
  }
  if (!TEMAS.includes(o.tema) || !MODOS.includes(o.modo) || !(o.n >= 3 && o.n <= 8)) throw new Error(`opção inválida: ${o.tema} ${o.modo} ${o.n}`);
  return o;
}

// letras e números, sem acento, caixa nem espaço: não importa se a pele quebra a palavra em vários elementos
const chapado = (s) => String(s).toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');

/* rodar(nome, async (t) => {...}, { salas, fora }): sobe servidor e navegador, roda, fecha tudo e sai com código diferente
   de 0 se algo falhou. salas: sobe também um servidor de salas só para este teste. fora: endereço já publicado, sem servidor local. */
async function rodar(nome, fn, { salas = false, fora = null } = {}) {
  const falhas = [], t0 = Date.now(); let srv, nav;
  const ok = (c, m) => { if (!c) { falhas.push(m); console.log('  FALHA:', m); } return !!c; };
  try {
    srv = fora ? { url: fora, fechar: async () => {} } : await servidor.iniciar({ salas });
    nav = await chromium.launch({ channel: 'chrome', headless: process.env.BB_HEADLESS !== '0', args: [
      '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + fala.garantir(),
      '--autoplay-policy=no-user-gesture-required', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows',
      '--host-resolver-rules=MAP boca.test localhost' ] }); // endereço sem https que não é localhost: sem microfone
    await fn({ ok, srv, nav, abrir: (o) => abrir(nav, srv, ok, o) });
  } catch (e) { ok(false, 'parou: ' + e.message.replace(/\x1b\[\d+m/g, '').split('\n').map((l) => l.trim()).filter((l, i) => !i || /intercepts|not (visible|enabled|stable)|esperava/.test(l)).slice(0, 3).join(' | ')); } finally {
    if (nav) await nav.close();
    if (srv) await srv.fechar();
  }
  console.log(`${nome}: ${falhas.length ? falhas.length + ' FALHA(S)' : 'tudo certo'} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  process.exitCode = falhas.length ? 1 : 0;
}

// roda na página antes do jogo: anota cada tela montada, com os dados que a pele (ou a tela de reserva) recebeu
function registrar() {
  const reg = window.__bb = { seq: 0, tela: null, d: null, hist: [] }, copia = (x) => JSON.parse(JSON.stringify(x === undefined ? {} : x));
  const vigia = (telas) => new Proxy(telas, { get(t, nome) {
    const original = t[nome]; if (typeof original !== 'function') return original;
    return function (r, d) {
      reg.seq++; reg.tela = nome; reg.d = copia(d); reg.hist.push({ tela: nome, d: reg.d });
      const v = original.apply(this, arguments);
      if (v && v.atualiza) { const at = v.atualiza; v.atualiza = function (js) { reg.d.jogadores = copia(js); return at.apply(this, arguments); }; }
      return v;
    };
  } });
  window.Peles = new Proxy({}, { set(t, id, pele) { if (pele && pele.telas) pele.telas = vigia(pele.telas); t[id] = pele; return true; } });
  let reserva; Object.defineProperty(window, 'Reserva', { get: () => reserva, set: (v) => { reserva = vigia(v); } });
}

/* abre o jogo num contexto novo. o = { tema, modo, altura, contexto, base, caminho }
   Sem tema e modo, abre sem nada na URL. caminho: endereço de sala, como "PATO-482". */
async function abrir(nav, srv, ok, o = {}) {
  const ctx = await nav.newContext(Object.assign({ viewport: { width: 384, height: o.altura || 740 }, isMobile: true, hasTouch: true, acceptDownloads: true }, o.contexto));
  const p = await ctx.newPage(), erros = [], quadros = [], base = o.base || srv.url;
  await p.addInitScript(registrar);
  p.setDefaultTimeout(15000);
  p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  p.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
  p.on('request', (r) => { if (/^(https?|wss?):/.test(r.url()) && !r.url().startsWith(base)) erros.push('pedido para fora: ' + r.url()); });
  p.on('response', (r) => { if (r.status() >= 400) erros.push(`${r.status()} em ${r.url().replace(base, '/')}`); });
  // tudo o que o servidor de salas mandou em texto para este aparelho
  p.on('websocket', (ws) => ws.on('framereceived', (f) => { if (typeof f.payload === 'string') quadros.push(JSON.parse(f.payload)); }));
  await p.goto(base + (o.caminho || '') + (o.tema ? `?tema=${o.tema}&modo=${o.modo || 'claro'}` : ''));
  await p.waitForSelector('#palco[data-tela]');
  if (o.tema) await exigirTema(p, o.tema, o.modo || 'claro');
  let visto = 0;
  const j = {
    p, ctx, erros, quadros,
    // espera uma tela montada depois da última conferida e devolve os dados que a pele recebeu
    async chega(tela, ms = 20000) {
      try { await p.waitForFunction(([t, n]) => window.__bb.seq > n && window.__bb.tela === t && document.querySelector('#palco').dataset.tela === t, [tela, visto], { timeout: ms }); }
      catch (e) { throw new Error(`esperava a tela "${tela}", estava em "${await j.tela()}" (${e.message.split('\n')[0]})`); }
      const r = await p.evaluate(() => ({ seq: window.__bb.seq, d: window.__bb.d })); visto = r.seq; return r.d;
    },
    /* espera a tela atual ser esta, com estes dados: em rede quem troca a tela é o servidor, e uma tela pode ser pulada */
    async em(tela, parte = {}, ms = 30000) {
      try { await p.waitForFunction(([t, q]) => { const b = window.__bb; return b && b.tela === t && document.querySelector('#palco').dataset.tela === t && Object.keys(q).every((k) => b.d[k] === q[k]); }, [tela, parte], { timeout: ms }); }
      catch (e) { throw new Error(`esperava "${tela}" ${JSON.stringify(parte)}, estava em ${await p.evaluate(() => JSON.stringify([window.__bb.tela, window.__bb.d]).slice(0, 220))}`); }
      return p.evaluate(() => window.__bb.d);
    },
    async recarregar() { visto = 0; await p.reload(); await p.waitForSelector('#palco[data-tela]'); },
    async local() { await j.chega('inicio'); await j.acao('local'); return j.chega('sala'); },
    async demo() { await j.chega('inicio'); await j.acao('demo'); },
    // grava o pedaço da tela, tentando de novo se o microfone de mentira só pegou silêncio
    async gravar(cedo) {
      for (let t = 0; t < 5; t++) {
        await j.acao('rec');
        if (cedo) { // parar antes do tempo
          await j.estado('gravando', 'feito', 'vazio'); await p.waitForTimeout(1300);
          if (await p.locator('#palco > [data-estado=gravando]').count()) await j.toque('[data-acao=rec]', 1500).catch(() => {});
        }
        await j.estado('feito', 'vazio');
        if (await p.locator('#palco > [data-estado=feito]').count()) return true;
      }
      return false;
    },
    tela: () => p.evaluate(() => document.querySelector('#palco').dataset.tela),
    /* toque de pessoa: o botão precisa estar à vista, ligado e sem nada por cima do centro.
       Não usa a espera de "parado" do Playwright porque a pele pode ter botão que pulsa o tempo todo. */
    async toque(sel, ms = 15000, vezes = 3) {
      await p.waitForSelector(sel, { timeout: ms });
      const livre = ([s, rolar]) => { const e = document.querySelector(s); if (!e || e.disabled) return false; if (rolar) e.scrollIntoView({ block: 'nearest' });
        const c = e.getBoundingClientRect(), a = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2); return !!a && e.contains(a); };
      try { await p.waitForFunction(livre, [sel, /data-(fita|toca|baixa)/.test(sel)], { timeout: ms }); }
      catch (e) { throw new Error(`não deu para tocar em ${sel} (desligado, coberto ou fora da tela) na tela "${await j.tela()}"`); }
      // o botão pode andar (animação de entrada) entre a medida e o toque: confere que o clique chegou nele
      await p.evaluate((x) => { window.__tocou = null; document.addEventListener('click', (ev) => { window.__tocou = !!ev.target.closest(x); }, { capture: true, once: true }); }, sel);
      try {
        await p.click(sel, { force: true, timeout: ms });
        if (await p.evaluate(() => window.__tocou) !== true) { if (process.env.BB_DETALHE) console.log(`  toque perdido em ${sel}`); throw new Error('not visible: o clique caiu fora do botão'); }
      }
      catch (e) {
        // em rede a tela pode ser montada de novo bem na hora (troca de dono): o clique não saiu, toca outra vez
        if (vezes > 1 && /not visible|not attached|detached/.test(e.message)) return j.toque(sel, ms, vezes - 1);
        throw new Error(`${sel} sumiu na hora do toque, na tela "${await j.tela()}", ${await p.evaluate(() => JSON.stringify(Object.assign({}, document.querySelector('#palco').firstElementChild.dataset)))}: ${e.message.split('\n')[0]}`);
      }
    },
    acao: (a) => j.toque(`#palco [data-acao=${a}]`),
    estado: (...es) => p.waitForSelector(es.map((e) => `#palco > [data-estado=${e}]`).join(','), { timeout: 10000 }),
    fase: (f) => p.waitForSelector(`#palco > [data-fase=${f}]`, { timeout: 40000 }),
    pular: () => p.evaluate(() => window.Jogo.pular()),
    async sentar(nomes) {
      for (const nome of nomes) { await p.fill('[data-form=entrar] input[name=nome]', nome); await j.toque('[data-form=entrar] button:not([type=button])'); }
    },
    // confere que os textos aparecem na tela (espera um pouco: números podem subir com animação)
    async mostra(textos, onde) {
      const alvos = textos.map(chapado);
      const falta = () => p.evaluate((as) => { const c = document.querySelector('#palco').textContent.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, ''); return as.filter((a) => !c.includes(a)); }, alvos);
      let f = await falta(); for (let i = 0; i < 20 && f.length; i++) { await p.waitForTimeout(200); f = await falta(); }
      ok(!f.length, `${onde}: não apareceu na tela: ${f.join(', ')}`);
    },
    // botões de ação visíveis têm de caber na tela, e a página não pode rolar
    async cabe(onde) {
      await p.waitForTimeout(900); // animação de entrada
      const fora = await p.evaluate(() => {
        const L = innerWidth, A = innerHeight, r = [], el = document.scrollingElement;
        if (el.scrollHeight > A + 1 || el.scrollWidth > L + 1) r.push(`página rola (${el.scrollWidth}x${el.scrollHeight})`);
        document.querySelectorAll('#palco [data-acao], #palco [data-form], #palco [data-tira], #palco [data-tema-id], #palco [data-modo-id]').forEach((e) => {
          const c = e.getBoundingClientRect(), nome = JSON.stringify(Object.assign({}, e.dataset));
          if (c.width && getComputedStyle(e).visibility !== 'hidden' && (c.left < -1 || c.top < -1 || c.right > L + 1 || c.bottom > A + 1)) r.push(`${nome} em ${[c.left, c.top, c.right, c.bottom].map(Math.round)}`);
        });
        return r;
      });
      ok(!fora.length, `${onde}: não coube em 384 de largura: ${fora.join('; ')}`);
    },
    async fechar() { ok(!erros.length, 'erros da página: ' + JSON.stringify([...new Set(erros)])); await ctx.close(); },
  };
  return j;
}

// o núcleo cai no tema padrão quando a pele não existe: sem esta conferência o teste passaria em falso
async function exigirTema(p, tema, modo) {
  const v = await p.evaluate((t) => ({ tem: !!(window.Peles && window.Peles[t]), tema: document.body.dataset.tema, modo: document.body.dataset.modo }), tema);
  if (!v.tem) throw new Error(`tema ${tema} ausente (window.Peles.${tema} não existe)`);
  if (v.tema !== tema || v.modo !== modo) throw new Error(`pedi ${tema}/${modo} na URL e o body ficou ${v.tema}/${v.modo}`);
}

module.exports = { TEMAS, MODOS, NOMES, opcoes, chapado, rodar, exigirTema };
