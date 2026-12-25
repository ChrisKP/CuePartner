import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function drawIcon(size, maskable = false) {
  const rgba = Buffer.alloc(size * size * 4);
  const setPx = (x, y, r, g, b, a = 255) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const idx = (y * size + x) * 4;
    if (a === 255) {
      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = 255;
    } else {
      const alpha = a / 255;
      const inv = 1 - alpha;
      rgba[idx] = Math.round(r * alpha + rgba[idx] * inv);
      rgba[idx + 1] = Math.round(g * alpha + rgba[idx + 1] * inv);
      rgba[idx + 2] = Math.round(b * alpha + rgba[idx + 2] * inv);
      rgba[idx + 3] = 255;
    }
  };

  // Fill background #09090b
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      setPx(x, y, 9, 9, 11, 255);
    }
  }

  const cx = size / 2;
  const cy = size / 2;
  const scale = maskable ? 0.72 : 1.0;

  // Inner rounded square (#18181b) for non-maskable icons
  if (!maskable) {
    const pad = size * 0.1;
    const rCorner = size * 0.16;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = Math.max(Math.abs(x - cx) - (size / 2 - pad - rCorner), 0);
        const dy = Math.max(Math.abs(y - cy) - (size / 2 - pad - rCorner), 0);
        const dist = Math.hypot(dx, dy);
        if (dist <= rCorner) {
          setPx(x, y, 24, 24, 27, 255);
          if (dist >= rCorner - Math.max(1.5, size * 0.008)) {
            setPx(x, y, 63, 63, 70, 220);
          }
        }
      }
    }
  }

  // Crisp amber cue ring (#f59e0b)
  const outerR = size * 0.28 * scale;
  const innerR = size * 0.235 * scale;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dist = Math.hypot(x - cx, y - cy);
      if (dist <= outerR && dist >= innerR) {
        const edge = Math.min(outerR - dist, dist - innerR);
        const alpha = Math.min(1, edge + 0.5) * 255;
        setPx(x, y, 245, 158, 11, alpha);
      }
    }
  }

  // Play / Cue triangle inside ring
  const triLeft = cx - size * 0.075 * scale;
  const triRight = cx + size * 0.125 * scale;
  const triTop = cy - size * 0.115 * scale;
  const triBottom = cy + size * 0.115 * scale;
  for (let y = Math.floor(triTop); y <= Math.ceil(triBottom); y++) {
    const t = Math.abs(y - cy) / (size * 0.115 * scale);
    if (t > 1) continue;
    const maxX = triRight - t * (triRight - triLeft);
    for (let x = Math.floor(triLeft); x <= Math.ceil(maxX); x++) {
      setPx(x, y, 245, 158, 11, 255);
    }
  }

  // Top amber/indigo accent clapper bar
  const barTop = Math.floor(cy - size * 0.28 * scale);
  const barBottom = Math.floor(cy - size * 0.215 * scale);
  const barLeft = Math.floor(cx - size * 0.22 * scale);
  const barRight = Math.floor(cx + size * 0.22 * scale);
  for (let y = barTop; y <= barBottom; y++) {
    for (let x = barLeft; x <= barRight; x++) {
      const stripe = Math.floor((x + y * 0.8) / (size * 0.08 * scale)) % 2 === 0;
      if (stripe) {
        setPx(x, y, 245, 158, 11, 230);
      } else {
        setPx(x, y, 99, 102, 241, 180);
      }
    }
  }

  return encodePng(size, size, rgba);
}

const outDir = path.resolve(process.cwd(), 'public');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'pwa-192x192.png'), drawIcon(192, false));
fs.writeFileSync(path.join(outDir, 'pwa-512x512.png'), drawIcon(512, false));
fs.writeFileSync(path.join(outDir, 'maskable-512x512.png'), drawIcon(512, true));
fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), drawIcon(180, false));
console.log('Generated PWA icons in', outDir);
