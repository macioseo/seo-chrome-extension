const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// Standard CRC32 table
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c;
}

function crc32(buf) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) {
    crc = crcTable[(crc ^ buf[i]) & 0xFF] ^ (crc >>> 8);
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function createChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = data.length;
  const chunk = Buffer.alloc(12 + len);
  chunk.writeUInt32BE(len, 0);
  typeBuf.copy(chunk, 4);
  data.copy(chunk, 8);
  const toCrc = Buffer.concat([typeBuf, data]);
  chunk.writeUInt32BE(crc32(toCrc), 8 + len);
  return chunk;
}

function generatePng(size) {
  const width = size;
  const height = size;
  const rawData = [];

  const center = size / 2;
  const radius = size * 0.44;

  for (let y = 0; y < height; y++) {
    rawData.push(0); // Filter type 0: None
    for (let x = 0; x < width; x++) {
      const dx = x - center;
      const dy = y - center;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // Rounded rectangle / badge icon:
      const rx = Math.abs(dx);
      const ry = Math.abs(dy);
      const cornerRadius = size * 0.22;
      const maxDim = size * 0.44;
      
      let inside = false;
      if (rx <= maxDim - cornerRadius && ry <= maxDim) inside = true;
      else if (ry <= maxDim - cornerRadius && rx <= maxDim) inside = true;
      else {
        const cdx = rx - (maxDim - cornerRadius);
        const cdy = ry - (maxDim - cornerRadius);
        if (cdx * cdx + cdy * cdy <= cornerRadius * cornerRadius) inside = true;
      }

      if (inside) {
        // Gradient from Deep Slate (top) to Dark Cyan (bottom)
        const t = y / height;
        let r = Math.round(15 + 10 * t);
        let g = Math.round(23 + 40 * t);
        let b = Math.round(42 + 60 * t);

        // Subtitle bar in the lower third (movie subtitle style)
        const barTop = size * 0.60;
        const barBottom = size * 0.74;
        const barLeft = size * 0.22;
        const barRight = size * 0.78;

        if (y >= barTop && y <= barBottom && x >= barLeft && x <= barRight) {
          // Vibrant Gold / Yellow subtitle bar (movie subtitles)
          r = 250;
          g = 204;
          b = 21;
        }

        // Radar / Search magnifier circle at upper center
        const sx = x - (center);
        const sy = y - (size * 0.40);
        const sdist = Math.sqrt(sx * sx + sy * sy);
        const ringOuter = size * 0.22;
        const ringInner = size * 0.14;

        if (sdist <= ringOuter && sdist >= ringInner) {
          // Cyan accent ring
          r = 56;
          g = 189;
          b = 248;
        } else if (sdist < ringInner) {
          // Inside search circle: bright dot
          if (sdist < size * 0.06) {
            r = 16;
            g = 185;
            b = 129; // Emerald green dot
          }
        }

        rawData.push(r, g, b, 255);
      } else {
        // Transparent outside
        rawData.push(0, 0, 0, 0);
      }
    }
  }

  const header = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // Bit depth
  ihdr[9] = 6; // Color type: RGBA
  ihdr[10] = 0; // Compression
  ihdr[11] = 0; // Filter
  ihdr[12] = 0; // Interlace

  const ihdrChunk = createChunk('IHDR', ihdr);
  const compressed = zlib.deflateSync(Buffer.from(rawData));
  const idatChunk = createChunk('IDAT', compressed);
  const iendChunk = createChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([header, ihdrChunk, idatChunk, iendChunk]);
}

[16, 32, 48, 128].forEach(size => {
  const png = generatePng(size);
  const outPath = path.join(__dirname, 'icons', `icon-${size}.png`);
  fs.writeFileSync(outPath, png);
  console.log(`Created ${outPath} (${png.length} bytes)`);
});
