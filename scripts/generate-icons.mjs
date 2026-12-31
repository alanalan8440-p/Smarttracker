// Generates crisp, valid PNG icons for BEAST MODE PWA without external image deps.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const outDir = path.resolve(process.cwd(), 'public', 'icons');
fs.mkdirSync(outDir, { recursive: true });

function crc32(buf) {
  let crc = -1;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(size, pixelFn) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixelFn(x, y, size);
      const p = rowStart + 1 + x * 4;
      raw[p] = r;
      raw[p + 1] = g;
      raw[p + 2] = b;
      raw[p + 3] = a;
    }
  }

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

function insideRoundedRect(x, y, size, radius) {
  const cx = x < radius ? radius : x > size - 1 - radius ? size - 1 - radius : x;
  const cy = y < radius ? radius : y > size - 1 - radius ? size - 1 - radius : y;
  return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2;
}

// Geometric "BM" / wolf-fang lightning mark in Neon Green #39FF88 on #080B0A
function drawBeastIcon(x, y, size, maskable = false) {
  const bg = [8, 11, 10, 255];
  const card = [17, 23, 19, 255];
  const neon = [57, 255, 136, 255];
  const soft = [163, 255, 191, 255];

  if (!maskable && !insideRoundedRect(x, y, size, size * 0.22)) {
    return [0, 0, 0, 0];
  }

  const nx = x / size;
  const ny = y / size;

  // Subtle inner border ring
  const distCenter = Math.hypot(nx - 0.5, ny - 0.5);
  let color = distCenter < 0.44 ? card : bg;

  if (!maskable && distCenter > 0.425 && distCenter < 0.445) {
    color = [36, 56, 42, 255];
  }

  // Stylized sharp "B" / angular shield chevron emblem
  const s = maskable ? 0.68 : 0.85;
  const ux = (nx - 0.5) / s;
  const uy = (ny - 0.5) / s;

  // Outer hexagonal diamond ring
  const hex = Math.max(Math.abs(ux) * 1.1 + Math.abs(uy) * 0.5, Math.abs(uy) * 0.95);
  if (hex > 0.36 && hex < 0.415) {
    color = [57, 255, 136, 170];
  }

  // Bold lightning/bolt slash representing BEAST MODE execution
  const inUpperBolt =
    uy >= -0.28 && uy <= 0.04 && ux >= -0.08 - uy * 0.55 && ux <= 0.14 - uy * 0.38;
  const inLowerBolt =
    uy >= -0.03 && uy <= 0.29 && ux >= -0.14 + uy * 0.38 && ux <= 0.09 + uy * 0.55;
  const inBar = Math.abs(uy) < 0.045 && ux >= -0.15 && ux <= 0.15;

  if (inUpperBolt || inLowerBolt || inBar) {
    color = uy < -0.05 ? soft : neon;
  }

  return color;
}

function drawBadge(x, y, size) {
  const nx = x / size;
  const ny = y / size;
  const ux = (nx - 0.5) / 0.9;
  const uy = (ny - 0.5) / 0.9;
  const inUpperBolt =
    uy >= -0.32 && uy <= 0.04 && ux >= -0.09 - uy * 0.55 && ux <= 0.15 - uy * 0.38;
  const inLowerBolt =
    uy >= -0.03 && uy <= 0.32 && ux >= -0.15 + uy * 0.38 && ux <= 0.09 + uy * 0.55;
  const inBar = Math.abs(uy) < 0.055 && ux >= -0.17 && ux <= 0.17;
  if (inUpperBolt || inLowerBolt || inBar) {
    return [255, 255, 255, 255];
  }
  return [0, 0, 0, 0];
}

fs.writeFileSync(path.join(outDir, 'icon-192.png'), encodePNG(192, (x, y, s) => drawBeastIcon(x, y, s, false)));
fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), encodePNG(180, (x, y, s) => drawBeastIcon(x, y, s, true)));
fs.writeFileSync(path.join(outDir, 'icon-512.png'), encodePNG(512, (x, y, s) => drawBeastIcon(x, y, s, false)));
fs.writeFileSync(path.join(outDir, 'icon-maskable-512.png'), encodePNG(512, (x, y, s) => drawBeastIcon(x, y, s, true)));
fs.writeFileSync(path.join(outDir, 'badge-72.png'), encodePNG(72, drawBadge));

console.log('Generated PWA icons in public/icons/');

