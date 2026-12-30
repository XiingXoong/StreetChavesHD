// Street Chaves patcher: builds patched exe from Chaves.orig.exe
// Usage: node patch.js <out.exe>
const fs = require('fs');
const path = require('path');
const src = path.join(__dirname, 'Chaves.orig.exe');
const out = process.argv[2] || path.join(__dirname, 'Chaves.patched.exe');
const B = Buffer.from(fs.readFileSync(src));
const peOff = B.readUInt32LE(0x3c);
const numSec = B.readUInt16LE(peOff + 6);
const optSize = B.readUInt16LE(peOff + 20);
const optOff = peOff + 24;
const imageBase = B.readUInt32LE(optOff + 28);
const secTable = optOff + optSize;
const secs = [];
for (let i = 0; i < numSec; i++) {
  const o = secTable + i * 40;
  secs.push({ name: B.toString('ascii', o, o + 8).replace(/\0+$/, ''), vsize: B.readUInt32LE(o + 8), vaddr: B.readUInt32LE(o + 12), rawsize: B.readUInt32LE(o + 16), rawptr: B.readUInt32LE(o + 20) });
}
function vaToOff(va) { const rva = va - imageBase; for (const s of secs) if (rva >= s.vaddr && rva < s.vaddr + Math.max(s.vsize, s.rawsize)) return s.rawptr + (rva - s.vaddr); throw new Error('bad va 0x' + va.toString(16)); }
function hex2(s) { return Buffer.from(s.replace(/\s+/g, '').match(/../g).map(x => parseInt(x, 16))); }
function put(va, hex) { const b = hex2(hex); const o = vaToOff(va); b.copy(B, o); console.log('patched 0x' + va.toString(16) + ' (' + b.length + ' bytes)'); }

// ---------------------------------------------------------------- menu: only 2 options
// Original: 1 = 400x300, 2 = TELA CHEIA (1) [works], 3 = TELA CHEIA (2) [broken]
if (!process.env.NOMENU) {
// Hide the "TELA CHEIA (2)" draw block (0x49eebd..0x49eee2, 38 bytes) -> nops
put(0x49eebd, '90'.repeat(0x26));
// Clamp selection to 1..2 (was 1..3)
put(0x49f15a, '02'); // cmp byte ptr [eax], 3 -> 2
put(0x49f164, '02'); // mov byte ptr [eax], 3 -> 2
// Rename "TELA CHEIA (1)" -> "TELA CHEIA" (length prefix 14 -> 10 at 0x4a4aebec)
put(0x4aebec, '0a');
}

// ---------------------------------------------------------------- one-shot centering on first timer tick
// Guard byte in unused tail of BSS page (zero-initialized, never referenced by the game)
const GUARD = 0x4b5f00;
const CAVE = 0x4af738;
if (!process.env.NOHOOK) {
  const chunks = [];
  let cur = CAVE;
  function db(...bytes) { const b = Buffer.from(bytes.flat()); chunks.push(b); cur += b.length; }
  function d32(v) { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return [...b]; }
  function call(target) { const rel = (target - (cur + 5)) | 0; const b = Buffer.alloc(5); b[0] = 0xE8; b.writeInt32LE(rel, 1); chunks.push(b); cur += 5; }
  function jmp(target) { const rel = (target - (cur + 5)) | 0; const b = Buffer.alloc(5); b[0] = 0xE9; b.writeInt32LE(rel, 1); chunks.push(b); cur += 5; }

  // if guard != 0 skip centering
  db(0x80, 0x3D, ...d32(GUARD), 0x00); // cmp byte ptr [GUARD], 0
  const jneChunk = chunks.length;
  const jnePos = cur;
  db(0x75, 0x00);                       // jne short skip (patched below)
  db(0xC6, 0x05, ...d32(GUARD), 0x01); // mov byte ptr [GUARD], 1
  db(0x6A, 0x00);                       // push 0 (SM_CXSCREEN)
  call(0x406b00);                       // GetSystemMetrics
  db(0x2D, ...d32(400));                // sub eax, 400
  db(0xD1, 0xF8);                       // sar eax, 1
  db(0x89, 0xC2);                       // mov edx, eax
  db(0xA1, ...d32(0x4b58c4));           // mov eax, [Form1]
  call(0x425b20);                       // SetLeft
  db(0x6A, 0x01);                       // push 1 (SM_CYSCREEN)
  call(0x406b00);                       // GetSystemMetrics
  db(0x2D, ...d32(300));                // sub eax, 300
  db(0xD1, 0xF8);                       // sar eax, 1
  db(0x89, 0xC2);                       // mov edx, eax
  db(0xA1, ...d32(0x4b58c4));           // mov eax, [Form1]
  call(0x425b40);                       // SetTop
  const skipPos = cur;
  chunks[jneChunk][1] = (skipPos - (jnePos + 2)) & 0xFF;
  // original instructions overwritten by the hook (must leave eax = surface pointer)
  db(0x8B, 0x86, ...d32(0x2D0));       // mov eax, [esi+0x2d0h]
  db(0x8B, 0x80, ...d32(0x270));       // mov eax, [eax+0x270h]
  jmp(0x49ed7d);

  const caveBuf = Buffer.concat(chunks);
  console.log('cave at 0x' + CAVE.toString(16) + ' size ' + caveBuf.length);
  caveBuf.copy(B, vaToOff(CAVE));

  // hook at 0x49ed71 (12 bytes of original code + padding)
  const rel = (CAVE - (0x49ed71 + 5)) | 0;
  const hook = Buffer.alloc(12, 0x90);
  hook[0] = 0xE9; hook.writeInt32LE(rel, 1);
  hook.copy(B, vaToOff(0x49ed71));
  console.log('hook 0x49ed71 -> 0x' + CAVE.toString(16));
}

fs.writeFileSync(out, B);
console.log('wrote', out, B.length, 'bytes');
