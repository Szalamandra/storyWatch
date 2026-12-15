// Reading an OpenStreetMap XML extract (.osm.gz) line by line, for scripts/build-paths.js.
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { createGunzip } from 'node:zlib';

export const attribute = (line, name) => line.match(new RegExp(` ${name}="([^"]*)"`))?.[1];

export const unescape = (value) =>
  value.replace(/&(quot|apos|lt|gt|amp|#\d+);/g, (all, name) =>
    ({ quot: '"', apos: "'", lt: '<', gt: '>', amp: '&' })[name] ?? String.fromCodePoint(Number(name.slice(1))),
  );

/** OSM XML has one element or tag per line. `onLine` gets every line, unzipped. */
export async function eachLine(file, onLine) {
  const lines = createInterface({ input: createReadStream(file).pipe(createGunzip()), crlfDelay: Infinity });
  for await (const line of lines) onLine(line);
}
