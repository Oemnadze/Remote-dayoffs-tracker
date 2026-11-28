// Draws the app icon (a calendar) and writes PNGs to public/. Run: npm run icons
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
const png = (size, pixel) => {
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b] = pixel(x, y, size);
      const o = y * (size * 3 + 1) + 1 + x * 3;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB, opaque (iOS shows transparency as black)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
};

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const roundRect = (px, py, x0, y0, x1, y1, r) => {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const qx = Math.abs(px - cx) - ((x1 - x0) / 2 - r);
  const qy = Math.abs(py - cy) - ((y1 - y0) / 2 - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r <= 0;
};
const circle = (px, py, cx, cy, r) => (px - cx) ** 2 + (py - cy) ** 2 <= r * r;

// Scene in 0..1 coordinates, kept inside the maskable safe zone.
function scene(u, v) {
  if (roundRect(u, v, 0.335, 0.19, 0.385, 0.32, 0.025) || roundRect(u, v, 0.615, 0.19, 0.665, 0.32, 0.025)) return hex('#1e293b');
  if (roundRect(u, v, 0.2, 0.25, 0.8, 0.8, 0.07)) {
    if (v < 0.4) return hex('#ff3b30');
    const dots = [
      [0.33, 0.52, '#007aff'], [0.5, 0.52, '#cbd5e1'], [0.67, 0.52, '#34c759'],
      [0.33, 0.67, '#cbd5e1'], [0.5, 0.67, '#ff9500'], [0.67, 0.67, '#cbd5e1'],
    ];
    for (const [cx, cy, c] of dots) if (circle(u, v, cx, cy, 0.05)) return hex(c);
    return [255, 255, 255];
  }
  const top = hex('#4f9dff'), bottom = hex('#0060df'); // background gradient
  return top.map((t, i) => Math.round(t + (bottom[i] - t) * v));
}

const SS = 4; // 4x4 supersampling for smooth edges
const pixel = (x, y, size) => {
  const acc = [0, 0, 0];
  for (let i = 0; i < SS; i++) for (let j = 0; j < SS; j++) {
    const c = scene((x + (i + 0.5) / SS) / size, (y + (j + 0.5) / SS) / size);
    acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2];
  }
  return acc.map((s) => Math.round(s / (SS * SS)));
};

for (const [name, size] of [['apple-touch-icon.png', 180], ['icon-192.png', 192], ['icon-512.png', 512]]) {
  writeFileSync(new URL(`../public/${name}`, import.meta.url), png(size, pixel));
  console.log('wrote public/' + name);
}
