// Heights for build-paths.js, from the "Terrain Tiles" of the AWS open data programme. In Budapest
// they are made from EU-DEM, the height model of the Copernicus programme.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';

const ZOOM = 14;
const TILES = 2 ** ZOOM;
const SIZE = 256;

const place = ([lng, lat]) => [
  ((lng + 180) / 360) * TILES,
  ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * TILES,
];

/** Reads the three colours of a PNG without interlacing, which is what these tiles are. */
export function readPng(bytes) {
  const parts = [];
  let header;
  for (let at = 8; at < bytes.length; ) {
    const length = bytes.readUInt32BE(at);
    const type = bytes.toString('latin1', at + 4, at + 8);
    const data = bytes.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') header = data;
    if (type === 'IDAT') parts.push(data);
    at += length + 12;
  }
  const [width, height, depth, colour, interlace] = [header.readUInt32BE(0), header.readUInt32BE(4), header[8], header[9], header[12]];
  if (depth !== 8 || ![2, 6].includes(colour) || interlace) throw new Error('This PNG has a form that is not supported.');
  const step = colour === 6 ? 4 : 3;
  const row = width * step;
  const raw = inflateSync(Buffer.concat(parts));
  const out = Buffer.alloc(row * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (row + 1)];
    for (let x = 0; x < row; x += 1) {
      const left = x >= step ? out[y * row + x - step] : 0;
      const up = y ? out[(y - 1) * row + x] : 0;
      const corner = y && x >= step ? out[(y - 1) * row + x - step] : 0;
      const guess = left + up - corner;
      const [dl, du, dc] = [Math.abs(guess - left), Math.abs(guess - up), Math.abs(guess - corner)];
      const paeth = dl <= du && dl <= dc ? left : du <= dc ? up : corner;
      out[y * row + x] = raw[y * (row + 1) + 1 + x] + [0, left, up, (left + up) >> 1, paeth][filter];
    }
  }
  return { out, step, width };
}

/** Downloads what is missing and returns a function: [lng, lat] to metres above the sea. */
export async function heightReader(folder, [west, south, east, north]) {
  mkdirSync(folder, { recursive: true });
  const tiles = new Map();
  const [x1, y1] = place([west, north]).map(Math.floor);
  const [x2, y2] = place([east, south]).map(Math.floor);
  for (let x = x1; x <= x2; x += 1) {
    for (let y = y1; y <= y2; y += 1) {
      const file = join(folder, `${x}-${y}.png`);
      if (!existsSync(file)) {
        const reply = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${ZOOM}/${x}/${y}.png`);
        if (!reply.ok) throw new Error(`No heights for tile ${x}/${y}: ${reply.status}`);
        writeFileSync(file, Buffer.from(await reply.arrayBuffer()));
      }
      tiles.set(`${x}-${y}`, readPng(readFileSync(file)));
    }
  }
  const pixel = (x, y) => {
    const { out, step, width } = tiles.get(`${Math.floor(x / SIZE)}-${Math.floor(y / SIZE)}`);
    const at = ((y % SIZE) * width + (x % SIZE)) * step;
    return out[at] * 256 + out[at + 1] + out[at + 2] / 256 - 32768;
  };
  return (point) => {
    const [x, y] = place(point).map((value) => value * SIZE - 0.5);
    const [left, top] = [Math.floor(x), Math.floor(y)];
    const [dx, dy] = [x - left, y - top];
    return (
      (1 - dy) * ((1 - dx) * pixel(left, top) + dx * pixel(left + 1, top)) +
      dy * ((1 - dx) * pixel(left, top + 1) + dx * pixel(left + 1, top + 1))
    );
  };
}
