// Makes the path data in public/paths/ from OpenStreetMap: the ways you may walk in Budapest.
// Only needed to refresh the data. The app itself never asks OpenStreetMap for anything.
//   npm run build-paths            uses what was downloaded before, if anything
//   npm run build-paths -- --new   downloads everything again
//   npm run build-paths -- --only addresses   makes only public/addresses/ again
// The ways come from the Budapest extract of BBBike, made for downloading. Only the border is asked
// from the shared Overpass server, in one small request with pauses when it is busy.
// The same extract gives the addresses in public/addresses/, for stops that give an address.
import { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { packAddresses } from '../src/formats/address.js';
import { readAddresses } from './addresses.js';
import { heightReader } from './heights.js';
import { attribute, eachLine, unescape } from './osm.js';
import { buildPaths } from './paths.js';

const root = join(import.meta.dirname, '..');
const cache = join(root, 'node_modules/.cache/storywatch-paths');
const target = join(root, 'public/paths');
const addressTarget = join(root, 'public/addresses');
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;
const EXTRACT = 'https://download.bbbike.org/osm/bbbike/Budapest/Budapest.osm.gz';
const OVERPASS = 'https://overpass-api.de/api/interpreter';
const HEADERS = { 'User-Agent': 'walking-paths-build/1.0' };

if (process.argv.includes('--new')) rmSync(cache, { recursive: true, force: true });
mkdirSync(cache, { recursive: true });

async function ask(name, query) {
  const file = join(cache, `${name}.json`);
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      const reply = await fetch(OVERPASS, {
        method: 'POST',
        body: new URLSearchParams({ data: `[out:json][timeout:90];${query}` }),
        headers: HEADERS,
        signal: AbortSignal.timeout(120_000),
      });
      const text = await reply.text();
      // A busy server may answer 200 with an error page, or stop in the middle and say so in `remark`.
      const data = reply.ok && text.startsWith('{') ? JSON.parse(text) : null;
      if (data && !data.remark && data.elements.length) {
        writeFileSync(file, text);
        return data;
      }
      console.log(`  ${name}: ${reply.status} ${data?.remark ?? ''}`);
    } catch (error) {
      console.log(`  ${name}: ${error.message}`);
    }
    await wait(15_000 * 2 ** attempt);
  }
  throw new Error(`No answer for ${name}. Run the command again later: what is already here is kept.`);
}

async function download(url, file) {
  if (existsSync(file)) return JSON.parse(readFileSync(`${file}.date`, 'utf8'));
  const reply = await fetch(url, { headers: HEADERS });
  if (!reply.ok) throw new Error(`${url}: ${reply.status}`);
  await pipeline(Readable.fromWeb(reply.body), createWriteStream(`${file}.part`));
  rmSync(file, { force: true });
  writeFileSync(`${file}.date`, JSON.stringify(new Date(reply.headers.get('last-modified') ?? Date.now()).toISOString().slice(0, 10)));
  renameSync(`${file}.part`, file);
  return JSON.parse(readFileSync(`${file}.date`, 'utf8'));
}

/** The ways with a `highway` tag, and the places of their points, as Overpass would give them. */
async function readWays(file) {
  const ways = [];
  let way = null;
  await eachLine(file, (line) => {
    const start = line.trimStart();
    if (start.startsWith('<way ')) way = { type: 'way', id: Number(attribute(start, 'id')), nodes: [], tags: {} };
    else if (way && start.startsWith('<nd ')) way.nodes.push(Number(attribute(start, 'ref')));
    else if (way && start.startsWith('<tag ')) way.tags[unescape(attribute(start, 'k'))] = unescape(attribute(start, 'v'));
    else if (way && start.startsWith('</way>')) {
      if (way.tags.highway) ways.push(way);
      way = null;
    }
  });
  const wanted = new Set(ways.flatMap(({ nodes }) => nodes));
  const nodes = [];
  await eachLine(file, (line) => {
    const start = line.trimStart();
    if (!start.startsWith('<node ')) return;
    const id = Number(attribute(start, 'id'));
    if (wanted.has(id)) nodes.push({ type: 'node', id, lat: Number(attribute(start, 'lat')), lon: Number(attribute(start, 'lon')) });
  });
  return [...nodes, ...ways];
}

const border = await ask('border', 'relation["boundary"="administrative"]["admin_level"="6"]["name"="Budapest"];out geom;');
const lines = border.elements[0].members
  .filter(({ type, role }) => type === 'way' && role === 'outer')
  .map(({ geometry }) => geometry.map(({ lon, lat }) => [lon, lat]));

const points = lines.flat();
const [west, east] = [Math.min(...points.map(([lng]) => lng)), Math.max(...points.map(([lng]) => lng))];
const [south, north] = [Math.min(...points.map(([, lat]) => lat)), Math.max(...points.map(([, lat]) => lat))];

const extract = join(cache, 'Budapest.osm.gz');
const date = await download(EXTRACT, extract);
if (only !== 'addresses') await writePaths();
await writeAddresses();

async function writePaths() {
  const elements = await readWays(extract);
  console.log(`${elements.length} nodes and ways with a highway tag, state of ${date}`);
  const heightAt = await heightReader(join(cache, 'heights'), [west - 0.05, south - 0.05, east + 0.05, north + 0.05]);
  const { squares, report } = buildPaths({ elements, border: lines, heightAt });
  console.log(report);

  rmSync(target, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  let size = 0;
  for (const [name, square] of squares) {
    const text = JSON.stringify(square);
    size += text.length;
    writeFileSync(join(target, `${name}.json`), text);
  }
  writeFileSync(join(target, 'index.json'), JSON.stringify({ date, squares: [...squares.keys()] }));
  writeFileSync(
    join(target, 'LICENSE.txt'),
    `The path data in this folder is made from OpenStreetMap, state of ${date}.
© OpenStreetMap contributors, https://www.openstreetmap.org/copyright
It is available under the Open Database License 1.0: https://opendatacommons.org/licenses/odbl/1-0/
It was made with scripts/build-paths.js: only ways open to walkers in Budapest, cut into squares.

The heights ("heights" in each square) were produced using Copernicus data and information funded by
the European Union - EU-DEM layers, through the Terrain Tiles of the AWS open data programme. They were
changed for this app: read at the junctions of the paths and rounded to whole metres.
`,
  );
  console.log(`${squares.size} squares, ${(size / 1e6).toFixed(1)} MB, state of ${date}`);
}

async function writeAddresses() {
  const { houses, report } = await readAddresses(extract, lines);
  console.log(report);
  rmSync(addressTarget, { recursive: true, force: true });
  mkdirSync(addressTarget, { recursive: true });
  let size = 0;
  const files = packAddresses(houses);
  // Every letter has a file, even an empty one, so the app never asks for a file that is not there.
  for (const name of [...'abcdefghijklmnopqrstuvwxyz0']) {
    const text = JSON.stringify(files[name] ?? {});
    size += text.length;
    writeFileSync(join(addressTarget, `${name}.json`), text);
  }
  writeFileSync(join(addressTarget, 'index.json'), JSON.stringify({ date }));
  writeFileSync(
    join(addressTarget, 'LICENSE.txt'),
    `The addresses in this folder are made from OpenStreetMap, state of ${date}.
© OpenStreetMap contributors, https://www.openstreetmap.org/copyright
They are available under the Open Database License 1.0: https://opendatacommons.org/licenses/odbl/1-0/
They were made with scripts/build-paths.js: street, house number, postcode and the middle of each
building or point in Budapest, grouped by the first letter of the street.
`,
  );
  console.log(`${houses.length} addresses, ${(size / 1e6).toFixed(1)} MB, state of ${date}`);
}
