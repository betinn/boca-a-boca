/* Servidor local do jogo, sem dependências.
   Uso: node ferramentas/servidor.js [porta]
   Serve o jogo em todas as interfaces, para abrir também pelo celular na mesma rede.
   Se existir certificado/cert.pem e certificado/chave.pem, sobe também em https na porta seguinte:
   o navegador só libera o microfone em https ou em localhost.
   Sobe junto o servidor de salas, se já estiver compilado, e repassa /ws para ele, como em produção.
   Nos testes: const s = await iniciar({ salas: true }); s.url; await s.fechar(); */
const http = require('http'), https = require('https'), fs = require('fs'), path = require('path'), os = require('os'), net = require('net');
const { iniciarSalas, COMPILAR } = require('./salas.js');

const RAIZ = path.join(__dirname, '..');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2',
  '.wav': 'audio/wav', '.webm': 'audio/webm', '.ico': 'image/x-icon' };
// só o que é do jogo sai pela rede: a chave do certificado e o histórico do git ficam de fora
const PUBLICO = /^(index\.html|robots\.txt|sitemap\.xml|previa\.png|nucleo|temas|fontes|dados)$/i;
const SALA = /^\/[A-Za-z]{4,5}-?[0-9]{3}\/?$/; // endereço de sala (/PATO-482): entrega o jogo, que lê o código
// a mesma política do site publicado (servidor/deploy/Caddyfile): o que ela barra lá tem de falhar aqui
const POLITICA = "default-src 'none'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; font-src 'self'; img-src 'self' data:; media-src 'self' blob:; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

function atender(req, res) {
  let rel;
  try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { res.writeHead(400); return res.end(); }
  if (SALA.test(rel)) rel = '/index.html';
  let arq = path.normalize(path.join(RAIZ, rel));
  if (arq.endsWith(path.sep)) arq = arq.slice(0, -1);
  const dentro = path.relative(RAIZ, arq);
  if (dentro && !PUBLICO.test(dentro.split(path.sep)[0])) { res.writeHead(404); return res.end(); }
  fs.stat(arq, (e, st) => {
    if (!e && st.isDirectory()) {
      if (!rel.endsWith('/')) { res.writeHead(302, { Location: rel + '/' }); return res.end(); }
      arq = path.join(arq, 'index.html');
    }
    fs.readFile(arq, (e2, dados) => {
      if (e2) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('não achei'); }
      res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store', 'Content-Security-Policy': POLITICA, 'Referrer-Policy': 'no-referrer' });
      res.end(dados);
    });
  });
}

// repassa o WebSocket de /ws, byte a byte, para o servidor de salas. "canais" guarda as conexões abertas.
function repassar(servidor, salas, canais) {
  servidor.on('upgrade', (req, cli, inicio) => {
    cli.on('error', () => cli.destroy());
    if (!salas || req.url.split('?')[0] !== '/ws') return cli.end('HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n');
    const srv = net.connect(salas.porta, '127.0.0.1', () => {
      const cab = []; for (let i = 0; i < req.rawHeaders.length; i += 2) cab.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}`);
      srv.write(`GET /ws HTTP/1.1\r\n${cab.join('\r\n')}\r\n\r\n`); srv.write(inicio); srv.pipe(cli); cli.pipe(srv);
    });
    canais.add(cli);
    srv.on('error', () => cli.destroy()); srv.on('close', () => cli.destroy()); cli.on('close', () => { canais.delete(cli); srv.destroy(); });
  });
}

/* iniciar({ porta, salas }) -> { url, porta, salas, cortar(), fechar() }: só neste computador, na primeira porta livre.
   Com salas: true sobe um servidor de salas só para ele. cortar() derruba as conexões abertas, como uma queda de rede. */
async function iniciar({ porta = 8773, salas = false } = {}) {
  const casa = salas ? await iniciarSalas() : null, canais = new Set(), s = http.createServer(atender);
  if (salas && !casa) throw new Error('servidor de salas não compilado. Rode: ' + COMPILAR);
  repassar(s, casa, canais);
  for (;; porta++) {
    const e = await new Promise((r) => { s.once('error', r); s.listen(porta, 'localhost', () => { s.removeListener('error', r); r(null); }); });
    if (!e) break; if (e.code !== 'EADDRINUSE') throw e;
  }
  const cortar = () => canais.forEach((c) => c.destroy());
  return { porta, url: `http://localhost:${porta}/`, salas: casa, cortar,
    async fechar() { cortar(); await new Promise((r) => { s.close(r); s.closeAllConnections(); }); if (casa) await casa.parar(); } };
}

async function linhaDeComando() {
  const porta = Number(process.argv[2]) || 8761, canais = new Set();
  const casa = await iniciarSalas(5120).catch((e) => { console.log('  ' + e.message); return null; });
  const redes = () => Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
  const s = http.createServer(atender); repassar(s, casa, canais);
  const ocupada = (e) => { console.log(e.code === 'EADDRINUSE' ? `porta ${e.port} ocupada, escolha outra: npm run servir -- 9000` : e.message); process.exit(1); };
  s.on('error', ocupada).listen(porta, () => {
    console.log(`Boca a Boca em http://localhost:${porta}/`);
    redes().forEach((ip) => console.log(`  na rede (sem microfone): http://${ip}:${porta}/`));
    console.log(casa ? '  salas: ligadas' : `  salas: desligadas, só "um celular só" funciona. Para ligar, compile o servidor e rode de novo:\n    ${COMPILAR}`);
  });
  let cred;
  try {
    cred = { key: fs.readFileSync(path.join(RAIZ, 'certificado', 'chave.pem')), cert: fs.readFileSync(path.join(RAIZ, 'certificado', 'cert.pem')) };
  } catch (e) { return console.log('  sem certificado: https desligado'); }
  const seguro = https.createServer(cred, atender); repassar(seguro, casa, canais);
  seguro.on('error', ocupada).listen(porta + 1, () => {
    redes().forEach((ip) => console.log(`  no celular, com microfone: https://${ip}:${porta + 1}/`));
  });
}
for (const sinal of ['SIGINT', 'SIGTERM']) if (require.main === module) process.on(sinal, () => process.exit(0)); // leva o servidor de salas junto

module.exports = { iniciar };
if (require.main === module) linhaDeComando();
