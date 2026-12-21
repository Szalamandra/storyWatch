// Builds the stops and walks that come with the app from the files in content/drafts/.
//   npm run build-catalogue
// Writes public/catalogue/: index.json, places.json (every stop with its address, for the Places
// screen) and one file per walk or stops file, with coordinates in place of addresses. Never edit that
// folder by hand. A file that does not pass the import check is left out.
// Also writes StoryWatch-places.md in the project folder: the same places as tables, for checking.
// The style guide, content/styles.json, goes to public/catalogue/styles.json when it passes its check.
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { describeProblem } from '../src/formats/describeProblem.js';
import { readStyles } from '../src/formats/styles.js';
import { strings } from '../src/i18n/strings.js';
import { buildCatalogue } from './catalogue.js';
import { lookedAtIn, placesList, stopsIn } from './places-list.js';
import { readAddressFile } from './readContent.js';

const source = new URL('../content/drafts/', import.meta.url);
const target = new URL('../public/catalogue/', import.meta.url);
const candidates = new URL('../content/candidates.md', import.meta.url);
const list = new URL('../StoryWatch-places.md', import.meta.url);
const styleGuide = new URL('../content/styles.json', import.meta.url);

const entries = readdirSync(source)
  .filter((name) => name.endsWith('.json'))
  .sort()
  .map((name) => ({ name: name.slice(0, -'.json'.length), text: readFileSync(new URL(name, source), 'utf8') }));

const { index, files, places, skipped, pins } = await buildCatalogue(entries, readAddressFile);

// The folder stays: on Windows, an editor that watches it can keep a deleted folder from being made again.
mkdirSync(target, { recursive: true });
for (const name of readdirSync(target)) unlinkSync(new URL(name, target));
writeFileSync(new URL('index.json', target), `${JSON.stringify(index)}\n`);
writeFileSync(new URL('places.json', target), `${JSON.stringify(places)}\n`);
for (const [name, file] of Object.entries(files)) writeFileSync(new URL(`${name}.json`, target), `${JSON.stringify(file)}\n`);
const styles = existsSync(styleGuide) ? readStyles(readFileSync(styleGuide, 'utf8')) : null;
if (styles?.file) writeFileSync(new URL('styles.json', target), `${JSON.stringify(styles.file)}\n`);

const texts = Object.fromEntries(entries.map(({ name, text }) => [name, text]));
writeFileSync(
  list,
  placesList({
    places,
    index,
    lookedAt: existsSync(candidates) ? lookedAtIn(readFileSync(candidates, 'utf8')) : [],
    leftOut: skipped.map(({ name, reasons }) => ({ name, stops: stopsIn(texts[name]), reasons })),
    today: new Date(),
  }),
);

for (const { name, kind, stops, reviewed } of index.files) console.log(`In the app: ${name} (${kind}, ${stops} stops, ${reviewed} checked)`);
const count = (test) => places.places.filter(test).length;
const own = ({ street, near }) => street && !near;
console.log(
  `Places: ${places.places.length} stops: ${count(own)} with an address, ${count((place) => !own(place) && place.place)} with the place in words, ` +
    `${count((place) => place.near && !place.place)} only near a house; ${count(({ guess }) => guess)} of the pins are a guess`,
);
for (const pin of pins) console.log(`  ? ${pin}`);
for (const { id, file, street, place } of places.places) {
  if (!street && !place) console.log(`  ? ${id} (${file}): no address and no house close by. Say in \`place\` where it is`);
}
console.log('The list for checking: StoryWatch-places.md');
if (!styles) console.log('No style guide: content/styles.json is missing');
else if (styles.file) console.log(`Style guide: ${styles.file.styles.length} styles, ${styles.file.styles.filter(({ reviewStatus }) => reviewStatus === 'reviewed').length} checked`);
else {
  console.log('LEFT OUT: content/styles.json');
  for (const problem of styles.problems) console.log(`  - ${describeProblem(problem, strings.en)}`);
}
for (const warning of styles?.warnings ?? []) console.log(`  ? content/styles.json: ${describeProblem(warning, strings.en)}`);
for (const { name, reasons } of skipped) {
  console.log(`LEFT OUT: ${name}`);
  for (const reason of reasons) console.log(`  - ${reason}`);
}
