// Stops in a file that give an address instead of coordinates get their coordinates here, after
// readWalk() or readStops() and before the import. The library only ever stores coordinates.
// Also runs in Node, for `npm run check-walk`, so nothing here may need a browser.
import { FAR_FROM_ADDRESS_M, fileOf, findAddress, housesOf, metersBetween, middleOfStreet, readAddress, readStreet, streetKey } from './address.js';

/**
 * `result` is what readWalk() or readStops() returned. `load(name)` gives a file of
 * public/addresses/, such as 't' for the streets that start with T. Returns a result of the same
 * shape. If an address cannot be placed, `file` is null and the problems name the stops.
 * Where a stop also has coordinates, they win, and the address only checks them.
 *
 * With `guessStreets`, a stop whose house is not found but whose street is goes to the middle of the
 * street. Only the build of the catalogue asks for this: its list of places can say that the pin is a
 * guess, the library cannot, so the import in the app refuses such a file.
 * `guesses` in the result is { [stop ID]: 'street' | 'place' }: placed so, or marked as a guess in the file.
 */
export async function placeAddresses(result, load, { guessStreets = false } = {}) {
  if (!result.file) return result;
  const { walk } = result.file;
  const [stops, path] = walk ? [walk.stops, ['walk', 'stops']] : [result.file.stops, ['stops']];

  const files = new Map();
  const housesIn = async (key) => {
    const name = fileOf(key);
    if (!files.has(name)) files.set(name, load(name));
    return housesOf(await files.get(name), key);
  };

  const problems = [];
  const warnings = [];
  const placed = [];
  const guesses = {};
  for (const [index, { address, place, guess, ...stop }] of stops.entries()) {
    placed.push(stop);
    if (guess && stop.location) guesses[stop.id] = 'place';
    if (!address) continue;
    const here = [...path, index, 'address'];
    // With coordinates in the file, a doubt about the address is only a warning.
    const report = (finding) => (stop.location ? warnings : problems).push({ path: here, ...finding });
    const wanted = readAddress(address);
    const street = wanted ?? readStreet(address);
    if (!wanted && street && stop.location) continue; // the coordinates say where on the street
    if (!wanted && !(street && guessStreets)) {
      report({ code: 'badAddress' });
      continue;
    }
    let houses;
    try {
      houses = await housesIn(streetKey(street.street));
    } catch {
      return { file: null, problems: [{ path: [], code: 'noAddressList' }], warnings: [] };
    }
    let { found, problem, values } = wanted ? findAddress(houses, wanted) : { problem: 'addressNotFound' };
    if (problem === 'addressNotFound' && guessStreets && !stop.location) {
      ({ found, problem, values } = middleOfStreet(houses, street));
      if (found) {
        stop.location = { type: 'Point', coordinates: found.coordinates };
        guesses[stop.id] = 'street';
        warnings.push({ path: here, code: 'placedByStreet', values: { label: found.label } });
        continue;
      }
    }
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
  return { file, problems: [], warnings: [...result.warnings, ...warnings], guesses };
}
