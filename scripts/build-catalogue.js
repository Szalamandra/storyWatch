// Builds the stops and walks that come with the app from the files in content/drafts/.
//   npm run build-catalogue
// Writes public/catalogue/: index.json and one file per walk or stops file, with coordinates in place
// of addresses. Never edit that folder by hand. A file that does not pass the import check is left out.
import { mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { buildCatalogue } from './catalogue.js';
import { readAddressFile } from './readContent.js';

const source = new URL('../content/drafts/', import.meta.url);
const target = new URL('../public/catalogue/', import.meta.url);

const entries = readdirSync(source)
  .filter((name) => name.endsWith('.json'))
  .sort()
  .map((name) => ({ name: name.slice(0, -'.json'.length), text: readFileSync(new URL(name, source), 'utf8') }));

const { index, files, skipped } = await buildCatalogue(entries, readAddressFile);

// The folder stays: on Windows, an editor that watches it can keep a deleted folder from being made again.
mkdirSync(target, { recursive: true });
for (const name of readdirSync(target)) unlinkSync(new URL(name, target));
writeFileSync(new URL('index.json', target), `${JSON.stringify(index)}\n`);
for (const [name, file] of Object.entries(files)) writeFileSync(new URL(`${name}.json`, target), `${JSON.stringify(file)}\n`);

for (const { name, kind, stops, reviewed } of index.files) console.log(`In the app: ${name} (${kind}, ${stops} stops, ${reviewed} checked)`);
for (const { name, reasons } of skipped) {
  console.log(`LEFT OUT: ${name}`);
  for (const reason of reasons) console.log(`  - ${reason}`);
}
