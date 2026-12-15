// What `npm run build-catalogue` writes, as a plain function so it can be tested.
import { describeProblem } from '../src/formats/describeProblem.js';
import { strings } from '../src/i18n/strings.js';
import { sameContent } from '../src/library/importPlan.js';
import { readContent } from './readContent.js';

export const CATALOGUE_FORMAT = 'storywatch.catalogue';
export const CATALOGUE_VERSION = 1;

/**
 * `entries`: [{ name, text }] in the order they should be read, `name` without `.json`.
 * Returns { index, files: { name: file }, skipped: [{ name, reasons }] }. A file that is not valid,
 * made up, or has a stop that another file has with other content, is left out and said why.
 */
export async function buildCatalogue(entries, readAddresses) {
  const files = {};
  const listed = [];
  const skipped = [];
  const seen = new Map(); // stop ID → { name, stop }

  for (const { name, text } of entries) {
    let result;
    try {
      result = await readContent(text, readAddresses);
    } catch {
      skipped.push({ name, reasons: ['unreadable'] });
      continue;
    }
    const { file, problems } = result;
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
    listed.push({
      name,
      kind: file.walk ? 'walk' : 'stops',
      ...(file.walk && { id: file.walk.id, title: file.walk.title }),
      bounds: boundsOf(stops),
      stops: stops.length,
      reviewed: stops.filter(({ reviewStatus }) => reviewStatus === 'reviewed').length,
    });
  }
  return { index: { format: CATALOGUE_FORMAT, version: CATALOGUE_VERSION, files: listed }, files, skipped };
}

/** [west, south, east, north] */
function boundsOf(stops) {
  const xs = stops.map(({ location }) => location.coordinates[0]);
  const ys = stops.map(({ location }) => location.coordinates[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
