// SPDX-License-Identifier: MIT
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const publicDir = path.join(repoRoot, "apps", "web", "public");
const iconsDir = path.join(publicDir, "icons");

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBytes = Buffer.from(type, "ascii");
  const lenBuf = Buffer.allocUnsafe(4);
  lenBuf.writeUInt32BE(data.length, 0);

  const crcInput = Buffer.concat([typeBytes, data]);
  const crcBuf = Buffer.allocUnsafe(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);

  return Buffer.concat([lenBuf, typeBytes, data, crcBuf]);
}

function encodePngRgba(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.allocUnsafe(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4;
  const raw = Buffer.allocUnsafe((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter type None
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const compressed = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function sdRoundedBox(px, py, cx, cy, halfW, halfH, radius) {
  const dx = Math.abs(px - cx) - halfW + radius;
  const dy = Math.abs(py - cy) - halfH + radius;
  const outDist = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  const inDist = Math.min(Math.max(dx, dy), 0);
  return outDist + inDist - radius;
}

function blendOver(dstR, dstG, dstB, dstA, srcR, srcG, srcB, srcA) {
  const a = clamp01(srcA);
  const inv = 1 - a;
  const outA = a + dstA * inv;
  if (outA <= 0) return [0, 0, 0, 0];
  const outR = (srcR * a + dstR * dstA * inv) / outA;
  const outG = (srcG * a + dstG * dstA * inv) / outA;
  const outB = (srcB * a + dstB * dstA * inv) / outA;
  return [outR, outG, outB, outA];
}

/**
 * Renders the Postapad sticky-note icon in normalized [0, 1] coordinates.
 */
function renderIconRgba(size, { maskable }) {
  const rgba = Buffer.alloc(size * size * 4);
  const aa = 1.25 / size;
  const scale = maskable ? 0.72 : 0.88;

  for (let y = 0; y < size; y += 1) {
    const ny = (y + 0.5) / size;
    for (let x = 0; x < size; x += 1) {
      const nx = (x + 0.5) / size;

      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;

      // 1. Background card (full-bleed for maskable, rounded square otherwise)
      if (maskable) {
        r = 30;
        g = 30;
        b = 34;
        a = 1;
      } else {
        const bgDist = sdRoundedBox(nx, ny, 0.5, 0.5, 0.45, 0.45, 0.14);
        const bgAlpha = 1 - smoothstep(-aa, aa, bgDist);
        if (bgAlpha > 0) {
          // Subtle vertical dark slate gradient
          const grad = clamp01(ny);
          const bgR = 36 - grad * 10;
          const bgG = 36 - grad * 10;
          const bgB = 42 - grad * 10;
          [r, g, b, a] = blendOver(r, g, b, a, bgR, bgG, bgB, bgAlpha);
        }
      }

      // Map coordinates into sticky-note canvas centered at (0.5, 0.5)
      const sx = (nx - 0.5) / scale + 0.5;
      const sy = (ny - 0.5) / scale + 0.5;

      // Note geometry: square sticky note with dog-ear fold at bottom-right
      const left = 0.21;
      const right = 0.79;
      const top = 0.20;
      const bottom = 0.80;
      const fold = 0.16; // corner cut size
      const cornerR = 0.045;

      // Soft drop shadow beneath sticky note
      const shadowDist = sdRoundedBox(sx, sy - 0.025, 0.5, 0.5, 0.29, 0.30, cornerR);
      const shadowAlpha = (1 - smoothstep(-aa * 6, aa * 10, shadowDist)) * 0.35;
      if (shadowAlpha > 0.001) {
        [r, g, b, a] = blendOver(r, g, b, a, 0, 0, 0, shadowAlpha);
      }

      // Sticky note body SDF: rounded box intersected with diagonal fold plane
      const noteBoxDist = sdRoundedBox(sx, sy, 0.5, 0.5, 0.29, 0.30, cornerR);
      const diagCutDist = (sx - (right - fold) + (sy - (bottom - fold)) - fold) * Math.SQRT1_2;
      const noteDist = Math.max(noteBoxDist, diagCutDist);
      const noteAlpha = 1 - smoothstep(-aa / scale, aa / scale, noteDist);

      if (noteAlpha > 0.001) {
        // Warm amber-gold gradient
        const t = clamp01((sy - top) / (bottom - top));
        let nr = 253 - t * 14; // #fde047 -> #facc15
        let ng = 224 - t * 32;
        let nb = 71 - t * 28;

        // Subtle top adhesive strip tint
        const headerMask = 1 - smoothstep(top + 0.08 - aa, top + 0.08 + aa, sy);
        nr = nr * (1 - 0.08 * headerMask) + 245 * (0.08 * headerMask);
        ng = ng * (1 - 0.08 * headerMask) + 158 * (0.08 * headerMask);
        nb = nb * (1 - 0.08 * headerMask) + 11 * (0.08 * headerMask);

        [r, g, b, a] = blendOver(r, g, b, a, nr, ng, nb, noteAlpha);
      }

      // Folded bottom-right corner triangle
      const foldOriginX = right - fold;
      const foldOriginY = bottom - fold;
      const foldInside =
        Math.max(foldOriginX - sx, foldOriginY - sy, -diagCutDist);
      const foldAlpha = 1 - smoothstep(-aa / scale, aa / scale, foldInside);
      if (foldAlpha > 0.001) {
        // Deeper amber for the folded flap
        [r, g, b, a] = blendOver(r, g, b, a, 217, 119, 6, foldAlpha);
      }

      // Crisp markdown/note lines inside the sticky note
      const lines = [
        { cx: 0.45, cy: 0.38, hw: 0.145, hh: 0.022 },
        { cx: 0.48, cy: 0.48, hw: 0.175, hh: 0.022 },
        { cx: 0.41, cy: 0.58, hw: 0.105, hh: 0.022 },
      ];
      for (const line of lines) {
        const lineDist = sdRoundedBox(sx, sy, line.cx, line.cy, line.hw, line.hh, 0.016);
        const lineAlpha = (1 - smoothstep(-aa / scale, aa / scale, lineDist)) * 0.85;
        if (lineAlpha > 0.001) {
          [r, g, b, a] = blendOver(r, g, b, a, 120, 53, 15, lineAlpha);
        }
      }

      // Small accent check/pin dot at top-left of note
      const dotDist = Math.hypot(sx - (left + 0.075), sy - (top + 0.075)) - 0.026;
      const dotAlpha = 1 - smoothstep(-aa / scale, aa / scale, dotDist);
      if (dotAlpha > 0.001) {
        [r, g, b, a] = blendOver(r, g, b, a, 37, 99, 235, dotAlpha);
      }

      const idx = (y * size + x) * 4;
      rgba[idx] = Math.round(clamp01(r / 255) * 255);
      rgba[idx + 1] = Math.round(clamp01(g / 255) * 255);
      rgba[idx + 2] = Math.round(clamp01(b / 255) * 255);
      rgba[idx + 3] = Math.round(clamp01(a) * 255);
    }
  }

  return rgba;
}

function buildFaviconSvg() {
  return `<!-- SPDX-License-Identifier: MIT -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#24242a" />
      <stop offset="100%" stop-color="#1a1a20" />
    </linearGradient>
    <linearGradient id="note" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fde047" />
      <stop offset="100%" stop-color="#facc15" />
    </linearGradient>
  </defs>
  <rect x="3" y="3" width="58" height="58" rx="13" fill="url(#bg)" />
  <path
    d="M17 15h30a3 3 0 0 1 3 3v21L39 50H17a3 3 0 0 1-3-3V18a3 3 0 0 1 3-3Z"
    fill="url(#note)"
  />
  <path d="M39 50V41a2 2 0 0 1 2-2h9Z" fill="#d97706" />
  <circle cx="21" cy="21" r="2.1" fill="#2563eb" />
  <rect x="21" y="26.5" width="18" height="3" rx="1.5" fill="#78350f" fill-opacity="0.85" />
  <rect x="21" y="32.5" width="22" height="3" rx="1.5" fill="#78350f" fill-opacity="0.85" />
  <rect x="21" y="38.5" width="13" height="3" rx="1.5" fill="#78350f" fill-opacity="0.85" />
</svg>
`;
}

function main() {
  fs.mkdirSync(iconsDir, { recursive: true });

  const svgPath = path.join(publicDir, "favicon.svg");
  fs.writeFileSync(svgPath, buildFaviconSvg(), "utf8");

  const targets = [
    { name: "icon-192.png", size: 192, maskable: false },
    { name: "icon-512.png", size: 512, maskable: false },
    { name: "icon-512-maskable.png", size: 512, maskable: true },
  ];

  for (const target of targets) {
    const rgba = renderIconRgba(target.size, { maskable: target.maskable });
    const png = encodePngRgba(target.size, target.size, rgba);
    fs.writeFileSync(path.join(iconsDir, target.name), png);
  }

  console.log("Generated favicon.svg and PNG icons in apps/web/public/icons/.");
}

main();
