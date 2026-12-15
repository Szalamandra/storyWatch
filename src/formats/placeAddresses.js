// Stops in a file that give an address instead of coordinates get their coordinates here, after
// readWalk() or readStops() and before the import. The library only ever stores coordinates.
// Also runs in Node, for `npm run check-walk`, so nothing here may need a browser.
import { FAR_FROM_ADDRESS_M, fileOf, findAddress, housesOf, metersBetween, readAddress, streetKey } from './address.js';

/**
 * `result` is what readWalk() or readStops() returned. `load(name)` gives a file of
 * public/addresses/, such as 't' for the streets that start with T. Returns a result of the same
 * shape. If an address cannot be placed, `file` is null and the problems name the stops.
 * Where a stop also has coordinates, they win, and the address only checks them.
 */
export async function placeAddresses(result, load) {
  if (!result.file) return result;
  const { walk } = result.file;
  const [stops, path] = walk ? [walk.stops, ['walk', 'stops']] : [result.file.stops, ['stops']];
  if (!stops.some(({ address }) => address)) return result;

  const files = new Map();
  const housesIn = async (key) => {
    const name = fileOf(key);
    if (!files.has(name)) files.set(name, load(name));
    return housesOf(await files.get(name), key);
  };

  const problems = [];
  const warnings = [];
  const placed = [];
  for (const [index, { address, ...stop }] of stops.entries()) {
    placed.push(stop);
    if (!address) continue;
    const here = [...path, index, 'address'];
    // With coordinates in the file, a doubt about the address is only a warning.
    const report = (finding) => (stop.location ? warnings : problems).push({ path: here, ...finding });
    const wanted = readAddress(address);
    if (!wanted) {
      report({ code: 'badAddress' });
      continue;
    }
    let houses;
    try {
      houses = await housesIn(streetKey(wanted.street));
    } catch {
      return { file: null, problems: [{ path: [], code: 'noAddressList' }], warnings: [] };
    }
    const { found, problem, values } = findAddress(houses, wanted);
    if (problem) report({ code: problem, values });
    else if (!stop.location) {
      stop.location = { type: 'Point', coordinates: found.coordinates };
      warnings.push({ path: here, code: 'placedByAddress', values: { label: found.label } });
    } else {
      const meters = Math.round(metersBetween(stop.location.coordinates, found.coordinates));
      if (meters > FAR_FROM_ADDRESS_M) warnings.push({ path: here, code: 'farFromAddress', values: { meters, label: found.label } });
    }
  }

  if (problems.length) return { file: null, problems, warnings: [] };
  const file = walk ? { ...result.file, walk: { ...walk, stops: placed } } : { ...result.file, stops: placed };
  return { file, problems: [], warnings: [...result.warnings, ...warnings] };
}
