// Gera um dgVoodoo.conf a partir do template, sobrescrevendo pares secao.chave=valor.
// Uso: node mkconf.js <saida.conf> General.ScalingMode=stretched_4_3 DirectX.Resolution=desktop ...
const fs = require('fs');
const path = require('path');
const src = path.join(__dirname, 'dgVoodoo.template.conf');
let lines = fs.readFileSync(src, 'utf8').split(/\r?\n/);
const out = process.argv[2];
const sets = {};
for (const a of process.argv.slice(3)) { const i = a.indexOf('='); sets[a.slice(0, i)] = a.slice(i + 1); }
let sec = '';
for (let i = 0; i < lines.length; i++) {
  const l = lines[i];
  const m = l.match(/^\[(.+)\]/);
  if (m) { sec = m[1]; continue; }
  const kv = l.match(/^([A-Za-z0-9_]+)\s*=\s?(.*)$/);
  if (kv) {
    const k = sec + '.' + kv[1];
    if (sets[k] !== undefined) {
      const pad = kv[1].length < 36 ? ' '.repeat(36 - kv[1].length) : ' ';
      lines[i] = kv[1] + pad + '= ' + sets[k];
      delete sets[k];
    }
  }
}
for (const k of Object.keys(sets)) console.log('NAO ENCONTRADO (secao/chave):', k);
fs.writeFileSync(out, lines.join('\r\n'));
console.log('escrito', out);
