/* Sobe o servidor de salas (servidor/, em Rust) já compilado.
   iniciarSalas(porta) -> { porta, parar() } na primeira porta livre a partir da pedida, ou null se o binário não existe. */
const { spawn } = require('child_process'), fs = require('fs'), path = require('path');
const BIN = process.env.BB_SERVIDOR || path.join(__dirname, '..', 'servidor', 'target', 'release', 'boca-a-boca' + (process.platform === 'win32' ? '.exe' : ''));
const COMPILAR = 'cargo build --release --manifest-path servidor/Cargo.toml';

function tentar(porta) {
  return new Promise((certo, errado) => {
    let saida = '', pronto = false;
    const f = spawn(BIN, { env: Object.assign({}, process.env, { BB_ESCUTA: `127.0.0.1:${porta}` }), stdio: ['ignore', 'pipe', 'pipe'] });
    const mata = () => f.kill(), prazo = setTimeout(() => { f.kill(); errado(new Error('o servidor de salas não respondeu')); }, 10000);
    process.once('exit', mata);
    f.stderr.on('data', (b) => { saida += b; });
    f.stdout.on('data', () => { // a primeira linha só sai depois de a porta abrir
      if (pronto) return; pronto = true; clearTimeout(prazo);
      certo({ porta, parar: () => new Promise((r) => { process.removeListener('exit', mata); if (f.exitCode !== null) return r(); f.once('exit', r); f.kill(); }) });
    });
    f.on('error', (e) => { clearTimeout(prazo); errado(e); });
    f.on('exit', () => { clearTimeout(prazo); process.removeListener('exit', mata); if (!pronto) errado(Object.assign(new Error('servidor de salas parou: ' + saida.trim()), { saiu: true })); });
  });
}
async function iniciarSalas(porta = 5140) {
  if (!fs.existsSync(BIN)) return null;
  for (let i = 0; ; i++) { try { return await tentar(porta + i); } catch (e) { if (!e.saiu || i >= 40) throw e; } }
}
module.exports = { iniciarSalas, COMPILAR };
