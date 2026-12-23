import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function writePng(filePath, width, height, pixelFn) {
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 3);
    raw[rowStart] = 0; // filter type 0
    for (let x = 0; x < width; x++) {
      const [r, g, b] = pixelFn(x, y, width, height);
      const idx = rowStart + 1 + x * 3;
      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw);
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, png);
}

// 1. Roof shingles pattern (sloped dark-grey shingle courses + sky)
writePng("demo-photos/roof-shingles.png", 480, 360, (x, y) => {
  const roofLine = 110 + Math.abs(x - 240) * 0.45;
  if (y < roofLine) return [185, 215, 240]; // sky
  if (y < roofLine + 8) return [55, 58, 64]; // ridge/eave trim
  const course = Math.floor(y / 22);
  const offset = (course % 2) * 24;
  const seam = (x + offset) % 48 < 2 || y % 22 < 2;
  if (seam) return [45, 48, 54];
  const shade = 78 + ((course * 11) % 18);
  return [shade, shade + 2, shade + 6];
});

// 2. Concrete foundation wall with visible diagonal crack + soil grading
writePng("demo-photos/foundation-crack.png", 480, 360, (x, y) => {
  if (y > 275) return [105, 88, 62]; // soil/mulch at base
  const crackX = 210 + Math.sin(y * 0.05) * 14 + (y - 120) * 0.25;
  if (y > 70 && y < 270 && Math.abs(x - crackX) < 2.4) {
    return [35, 35, 38]; // dark crack
  }
  const blockSeam = y % 45 < 2 || (x + (Math.floor(y / 45) % 2) * 50) % 100 < 2;
  return blockSeam ? [135, 138, 140] : [172, 175, 176];
});

// 3. Concrete driveway with surface spalling/pitting
writePng("demo-photos/driveway-spalling.png", 480, 360, (x, y) => {
  if (x < 60 || x > 420) return [92, 132, 74]; // lawn edges
  const dist = Math.hypot(x - 250, y - 190);
  if (dist < 42 && ((x * 7 + y * 13) % 11 < 6)) {
    return [110, 108, 104]; // spalled/pitted aggregate
  }
  if (Math.abs(y - 180) < 2) return [120, 122, 124]; // expansion joint
  return [192, 194, 190]; // concrete slab
});

console.log("Generated 3 synthetic demo photos in demo-photos/.");
