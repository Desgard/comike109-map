// 用 src/art/sprites.json 里的原创点阵生成图标和启动图:node scripts/make-art.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';

const { mascot, palette, icons } = JSON.parse(readFileSync(new URL('../src/art/sprites.json', import.meta.url)));
const SIZE = 1024;

function png(pixels, size = SIZE) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head.set([8, 6, 0, 0, 0], 8);
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) pixels.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

function canvas(bg) {
  const buf = Buffer.alloc(SIZE * SIZE * 4);
  const rect = (x, y, w, h, hex) => {
    const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) buf.set([...rgb, 255], (j * SIZE + i) * 4);
  };
  if (bg) rect(0, 0, SIZE, SIZE, bg);
  return { buf, rect };
}

function cat(c, cell, mono) {
  const ox = Math.round((SIZE - mascot[0].length * cell) / 2);
  const oy = Math.round((SIZE - mascot.length * cell) / 2);
  mascot.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === '.') return;
      // 单色图标只保留轮廓和深色部分
      if (mono && ch !== 'k') return;
      c.rect(ox + x * cell, oy + y * cell, cell, cell, mono ? '#FFFFFF' : palette[ch]);
    }),
  );
}

const save = (name, c) => writeFileSync(new URL(`../assets/${name}`, import.meta.url), png(c.buf));

const icon = canvas('#FF8FB1');
for (let y = 0; y < SIZE; y += 64) for (let x = (y / 64) % 2 ? 64 : 0; x < SIZE; x += 128) icon.rect(x, y, 64, 64, '#FF9DBB');
cat(icon, 40);
save('icon.png', icon);

const fg = canvas();
cat(fg, 30);
save('android-icon-foreground.png', fg);

const mono = canvas();
cat(mono, 30, true);
save('android-icon-monochrome.png', mono);

const splash = canvas();
cat(splash, 48);
save('splash-icon.png', splash);
// iPhone Duo 系统标签栏用的模板图标(24pt@3x),颜色由系统着色。
mkdirSync(new URL('../assets/tabs/', import.meta.url), { recursive: true });
for (const name of ['shop', 'map', 'heartFill', 'book', 'compass']) {
  const size = icons[name].length * 6;
  const buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (icons[name][Math.floor(y / 6)][Math.floor(x / 6)] === '#') buf[(y * size + x) * 4 + 3] = 255;
  writeFileSync(new URL(`../assets/tabs/${name}@3x.png`, import.meta.url), png(buf, size));
}
console.log('assets 已生成');
