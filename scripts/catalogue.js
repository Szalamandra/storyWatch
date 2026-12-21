// What `npm run build-catalogue` writes, as a plain function so it can be tested.
import { describeProblem } from '../src/formats/describeProblem.js';
import { strings } from '../src/i18n/strings.js';
import { sameContent } from '../src/library/importPlan.js';
import { addressesIn, buildPlaces, placeWordsIn, readAllHouses } from './places.js';
import { readContent } from './readContent.js';

export const CATALOGUE_FORMAT = 'storywatch.catalogue';
export const CATALOGUE_VERSION = 1;

// Names the folder already uses for its own files.
const RESERVED = ['index', 'places', 'styles', 'areas'];
// Warnings about where a pin stands that the build prints.
const ABOUT_PINS = ['farFromAddress', 'placedByStreet'];

/**
 * `entries`: [{ name, text }] in the order they should be read, `name` without `.json`.
 * Returns { index, files: { name: file }, places, skipped: [{ name, reasons }], pins }. A file that is not
 * valid, made up, or has a stop that another file has with other content, is left out and said why.
 * `places` is the list for the Places screen (scripts/places.js). `pins` are lines about pins that are a
 * guess or stand far from their address.
 */
export async function buildCatalogue(entries, readAddresses) {
  const files = {};
  const listed = [];
  const skipped = [];
  const seen = new Map(); // stop ID → { name, stop }
  const forPlaces = [];
  const pins = [];

  for (const { name, text } of entries) {
    if (RESERVED.includes(name)) {
      skipped.push({ name, reasons: [`${name}.json is a name the catalogue uses itself`] });
      continue;
    }
    let result;
    try {
      result = await readContent(text, readAddresses);
    } catch {
      skipped.push({ name, reasons: ['unreadable'] });
      continue;
    }
    const { file, problems, warnings, guesses } = result;
    if (!file) {
      skipped.push({ name, reasons: problems.map((problem) => describeProblem(problem, strings.en)) });
      continue;
    }
    if (file.illustrative) {
      skipped.push({ name, reasons: ['made-up content (illustrative: true)'] });
      continue;
    }
    const stops = file.walk?.stops ?? file.stops;
    const clashes = stops.flatMap((stop) => {
      const earlier = seen.get(stop.id);
      return earlier && !sameContent(earlier.stop, stop) ? [`stop ${stop.id} differs from the one in ${earlier.name}`] : [];
    });
    if (clashes.length) {
      skipped.push({ name, reasons: clashes });
      continue;
    }
    for (const stop of stops) if (!seen.has(stop.id)) seen.set(stop.id, { name, stop });
    files[name] = file;
    forPlaces.push({ name, stops, addresses: addressesIn(text), words: placeWordsIn(text), guesses });
    for (const { path, code, values } of warnings) {
      if (ABOUT_PINS.includes(code)) pins.push(`${stops[path.at(-2)].id} (${name}): ${describeProblem({ path: [], code, values }, strings.en)}`);
    }
    listed.push({
      name,
      kind: file.walk ? 'walk' : 'stops',
      ...(file.walk && { id: file.walk.id, title: file.walk.title }),
      bounds: boundsOf(stops),
      stops: stops.length,
      reviewed: stops.filter(({ reviewStatus }) => reviewStatus === 'reviewed').length,
    });
  }
  const houses = forPlaces.length ? await readAllHouses(readAddresses) : [];
  const places = buildPlaces(forPlaces, houses);
  return { index: { format: CATALOGUE_FORMAT, version: CATALOGUE_VERSION, files: listed }, files, places, skipped, pins };
}

/** Where the area guide and the stops of the app do not fit: listed stops the app has not, and stops in no area. */
export function compareWithPlaces(areas, places) {
  const known = new Set(places.map(({ id }) => id));
  const listed = new Set(areas.flatMap(({ stops }) => stops));
  return {
    unknown: areas.flatMap((area) => area.stops.filter((id) => !known.has(id)).map((id) => ({ area: area.id, id }))),
    without: [...known].filter((id) => !listed.has(id)),
  };
}

/** [west, south, east, north] */
function boundsOf(stops) {
  const xs = stops.map(({ location }) => location.coordinates[0]);
  const ys = stops.map(({ location }) => location.coordinates[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
