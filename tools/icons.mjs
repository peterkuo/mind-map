// Original minimalist mind map branching glyph (anti-aliased 2x supersampled PNG).
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / lenSq));
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}

function distToRoundRect(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - (hw - r);
  const qy = Math.abs(py - cy) - (hh - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

// Evaluate coverage [0..1] for a normalized coordinate u,v in [0..1].
function sample(u, v) {
  // Subtle rounded-edge background gradient (deep pine green #345747 -> #2b4a3c).
  const grad = Math.max(0, Math.min(1, (u + v) * 0.5));
  const bgR = Math.round(0x37 - grad * 0x0a);
  const bgG = Math.round(0x5c - grad * 0x0e);
  const bgB = Math.round(0x4b - grad * 0x0c);

  const branches = [
    // Root -> left top, left bottom, right top, right bottom (smooth cubic sampled as polyline)
    { c0: [0.39, 0.50], c1: [0.32, 0.50], c2: [0.30, 0.28], c3: [0.23, 0.28] },
    { c0: [0.39, 0.50], c1: [0.32, 0.50], c2: [0.30, 0.72], c3: [0.23, 0.72] },
    { c0: [0.61, 0.50], c1: [0.68, 0.50], c2: [0.70, 0.28], c3: [0.77, 0.28] },
    { c0: [0.61, 0.50], c1: [0.68, 0.50], c2: [0.70, 0.50], c3: [0.77, 0.50] },
    { c0: [0.61, 0.50], c1: [0.68, 0.50], c2: [0.70, 0.72], c3: [0.77, 0.72] }
  ];

  let minLine = Infinity;
  for (const b of branches) {
    let prevX = b.c0[0], prevY = b.c0[1];
    for (let s = 1; s <= 14; s++) {
      const t = s / 14;
      const mt = 1 - t;
      const x = mt * mt * mt * b.c0[0] + 3 * mt * mt * t * b.c1[0] + 3 * mt * t * t * b.c2[0] + t * t * t * b.c3[0];
      const y = mt * mt * mt * b.c0[1] + 3 * mt * mt * t * b.c1[1] + 3 * mt * t * t * b.c2[1] + t * t * t * b.c3[1];
      minLine = Math.min(minLine, distToSegment(u, v, prevX, prevY, x, y));
      prevX = x;
      prevY = y;
    }
  }

  // Root rounded pill
  const dRoot = distToRoundRect(u, v, 0.50, 0.50, 0.125, 0.088, 0.044);
  // Subtle inner notch/accent inside root to feel crafted
  const dRootInner = distToRoundRect(u, v, 0.50, 0.50, 0.072, 0.017, 0.0085);

  // Leaf nodes (left 2, right 3)
  const leaves = [
    [0.21, 0.28, 0.068, 0.048, 0.024],
    [0.21, 0.72, 0.068, 0.048, 0.024],
    [0.79, 0.28, 0.068, 0.048, 0.024],
    [0.79, 0.50, 0.068, 0.048, 0.024],
    [0.79, 0.72, 0.068, 0.048, 0.024]
  ];
  let dLeaf = Infinity;
  for (const [cx, cy, hw, hh, r] of leaves) {
    dLeaf = Math.min(dLeaf, distToRoundRect(u, v, cx, cy, hw, hh, r));
  }

  const cream = [0xf5, 0xf3, 0xec];
  const sage = [0xa9, 0xc9, 0xb8];

  let r = bgR, g = bgG, b = bgB;

  // Draw curves first in muted sage-cream
  if (minLine < 0.022) {
    const a = 0.88;
    r = Math.round(r * (1 - a) + sage[0] * a);
    g = Math.round(g * (1 - a) + sage[1] * a);
    b = Math.round(b * (1 - a) + sage[2] * a);
  }
  // Draw leaf nodes in warm cream
  if (dLeaf <= 0) {
    r = cream[0]; g = cream[1]; b = cream[2];
  }
  // Draw root node in crisp warm white
  if (dRoot <= 0) {
    r = 0xff; g = 0xfe; b = 0xf9;
    if (dRootInner <= 0) {
      r = bgR; g = bgG; b = bgB;
    }
  }
  return [r, g, b];
}

mkdirSync('icons', { recursive: true });
const sub = 3; // 3x3 supersampling for clean anti-aliasing
for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let rr = 0, gg = 0, bb = 0;
      for (let sy = 0; sy < sub; sy++) {
        for (let sx = 0; sx < sub; sx++) {
          const u = (x + (sx + 0.5) / sub) / n;
          const v = (y + (sy + 0.5) / sub) / n;
          const [r, g, b] = sample(u, v);
          rr += r; gg += g; bb += b;
        }
      }
      const div = sub * sub;
      const idx = y * (n * 3 + 1) + 1 + x * 3;
      data[idx] = Math.round(rr / div);
      data[idx + 1] = Math.round(gg / div);
      data[idx + 2] = Math.round(bb / div);
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(n), u32(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
console.log('Generated icons/app-180.png, app-192.png, app-512.png');
