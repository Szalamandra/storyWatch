// Builds the stops and walks that come with the app from the files in content/drafts/.
//   npm run build-catalogue
// Writes public/catalogue/: index.json, places.json (every stop with its address, for the Places
// screen) and one file per walk or stops file, with coordinates in place of addresses. Never edit that
// folder by hand. A file that does not pass the import check is left out.
// Also writes StoryWatch-places.md in the project folder: the same places as tables, for checking.
// The style guide, content/styles.json, and the area guide, content/areas.json, go to the same folder when they
// pass their check. StoryWatch-styles.md, also in the project folder, lists the style notes, where the stops
// name them, and style words with no note yet, for writing the missing ones.
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { readAreas } from '../src/formats/areas.js';
import { describeProblem } from '../src/formats/describeProblem.js';
import { readStyles } from '../src/formats/styles.js';
import { strings } from '../src/i18n/strings.js';
import { buildCatalogue, compareWithPlaces } from './catalogue.js';
import { lookedAtIn, placesList, stopsIn } from './places-list.js';
import { readAddressFile } from './readContent.js';
import { stylesList } from './styles-list.js';

const source = new URL('../content/drafts/', import.meta.url);
const target = new URL('../public/catalogue/', import.meta.url);
const candidates = new URL('../content/candidates.md', import.meta.url);
const list = new URL('../StoryWatch-places.md', import.meta.url);
const styleList = new URL('../StoryWatch-styles.md', import.meta.url);
const guides = [
  { name: 'styles', what: 'Style guide', read: readStyles },
  { name: 'areas', what: 'Area guide', read: readAreas },
];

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
for (const guide of guides) {
  const url = new URL(`../content/${guide.name}.json`, import.meta.url);
  guide.result = existsSync(url) ? guide.read(readFileSync(url, 'utf8')) : null;
  if (guide.result?.file) writeFileSync(new URL(`${guide.name}.json`, target), `${JSON.stringify(guide.result.file)}\n`);
}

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

const guide = (name) => guides.find((each) => each.name === name).result;
const appStops = new Map();
for (const file of Object.values(files)) {
  for (const stop of file.walk?.stops ?? file.stops) if (!appStops.has(stop.id)) appStops.set(stop.id, stop);
}
writeFileSync(
  styleList,
  stylesList({
    styles: guide('styles')?.file?.styles ?? null,
    styleProblems: guide('styles')
      ? guide('styles').problems.map((problem) => describeProblem(problem, strings.en))
      : ['content/styles.json is missing'],
    stops: [...appStops.values()],
    areas: guide('areas')?.file?.areas ?? [],
    places: places.places,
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
console.log('The style list for checking: StoryWatch-styles.md');
for (const { name, what, result } of guides) {
  const entriesOf = result?.file?.[name];
  if (!result) console.log(`No ${what.toLowerCase()}: content/${name}.json is missing`);
  else if (entriesOf) console.log(`${what}: ${entriesOf.length} ${name}, ${entriesOf.filter(({ reviewStatus }) => reviewStatus === 'reviewed').length} checked`);
  else {
    console.log(`LEFT OUT: content/${name}.json`);
    for (const problem of result.problems) console.log(`  - ${describeProblem(problem, strings.en)}`);
  }
  for (const warning of result?.warnings ?? []) console.log(`  ? content/${name}.json: ${describeProblem(warning, strings.en)}`);
}
const areas = guides.find(({ name }) => name === 'areas').result?.file?.areas;
if (areas) {
  const { unknown, without } = compareWithPlaces(areas, places.places);
  for (const { area, id } of unknown) console.log(`  ? content/areas.json: ${area} lists ${id}, which is not a stop of the app`);
  if (without.length) console.log(`  ? ${without.length} stops are in no area, so their walks get no text from them: ${without.join(', ')}`);
}
for (const { name, reasons } of skipped) {
  console.log(`LEFT OUT: ${name}`);
  for (const reason of reasons) console.log(`  - ${reason}`);
}
