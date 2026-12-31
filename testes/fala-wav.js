/* Gera o áudio do microfone de mentira do Chrome: 1 s de som parecido com fala e 2 s de quase silêncio, em laço. */
const fs = require('fs'), path = require('path');
const ARQ = path.join(__dirname, 'saida', 'fala.wav');

function garantir() {
  if (fs.existsSync(ARQ)) return ARQ;
  const sr = 48000, n = sr * 3, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const t = i / sr; let v = (Math.random() - 0.5) * 0.004;
    if (t < 1) v += 0.5 * Math.sin(Math.PI * t) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 5 * t)) * (Math.sin(2 * Math.PI * 180 * t) + 0.5 * Math.sin(2 * Math.PI * 720 * t)) / 1.5;
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2);
  }
  fs.mkdirSync(path.dirname(ARQ), { recursive: true });
  fs.writeFileSync(ARQ, b);
  return ARQ;
}
module.exports = { garantir };
