// The list of places that `npm run build-catalogue` writes to public/catalogue/places.json: every stop
// of the app with its address and district, so the Places screen can list and search them without
// reading every catalogue file. Works out addresses only from public/addresses/; nothing goes online.
import { fileOf, findAddress, housesOf, metersBetween, readAddress, streetKey } from '../src/formats/address.js';

export const PLACES_FORMAT = 'storywatch.places';
export const PLACES_VERSION = 1;
export const NEAR_HOUSE_M = 60; // a stop without an address is shown "near" a house this close
const DISTRICT_HOUSE_M = 150; // its district comes from the nearest house with a postcode, this close,
const DISTRICT_AREA_M = 600; // or else from all the houses this close, if they agree
const ADDRESS_FILES = ['0', ...'abcdefghijklmnopqrstuvwxyz'];

/** 1123 → 12, the district of a Budapest postcode. Null for anything else. */
export function districtOf(postcode) {
  const match = /^1(\d\d)\d$/.exec(postcode ?? '');
  const district = match && Number(match[1]);
  return district >= 1 && district <= 23 ? district : null;
}

/** Every house of the address list, decoded once. Files that cannot be read are left out. */
export async function readAllHouses(readAddresses) {
  const houses = [];
  for (const name of ADDRESS_FILES) {
    let file;
    try {
      file = await readAddresses(name);
    } catch {
      continue;
    }
    for (const key of Object.keys(file ?? {})) houses.push(...housesOf(file, key));
  }
  return houses;
}

/** The house nearest to a point, within `limit` metres and passing `test`, or null. */
export function nearestHouse(houses, coordinates, limit, test = () => true) {
  // A quick box first: 0.001° is at least 75 m here.
  const box = (limit / 75) * 0.001;
  let best = null;
  let bestMeters = limit;
  for (const house of houses) {
    const [x, y] = house.coordinates;
    if (Math.abs(x - coordinates[0]) > box || Math.abs(y - coordinates[1]) > box || !test(house)) continue;
    const meters = metersBetween(coordinates, house.coordinates);
    if (meters <= bestMeters) [best, bestMeters] = [house, meters];
  }
  return best;
}

/** The district around a point: of the nearest house, or of all houses further out if they agree. */
export function districtAround(houses, coordinates) {
  const withDistrict = (house) => districtOf(house.postcode) !== null;
  const nearest = nearestHouse(houses, coordinates, DISTRICT_HOUSE_M, withDistrict);
  if (nearest) return districtOf(nearest.postcode);
  const box = (DISTRICT_AREA_M / 75) * 0.001;
  const found = new Set();
  for (const house of houses) {
    const [x, y] = house.coordinates;
    if (Math.abs(x - coordinates[0]) > box || Math.abs(y - coordinates[1]) > box || !withDistrict(house)) continue;
    if (metersBetween(coordinates, house.coordinates) <= DISTRICT_AREA_M) found.add(districtOf(house.postcode));
  }
  return found.size === 1 ? [...found][0] : null;
}

/** The address a file gives for a stop, as the address list writes the street. */
function givenAddress(text, byLetter) {
  const wanted = readAddress(text);
  if (!wanted) return null;
  const key = streetKey(wanted.street);
  const onStreet = (byLetter.get(fileOf(key)) ?? []).filter((house) => streetKey(house.name) === key);
  const { found } = findAddress(onStreet, wanted);
  const house = found && onStreet.find(({ coordinates }) => coordinates === found.coordinates);
  return {
    street: house?.name ?? wanted.street,
    number: wanted.number,
    postcode: wanted.postcode ?? house?.postcode ?? null,
  };
}

/**
 * `files`: [{ name, stops, addresses }] as the catalogue lists them; `stops` with coordinates,
 * `addresses` the address text each stop ID had in its draft. `houses` from readAllHouses().
 * Each stop is listed once, from the first file that has it.
 */
export function buildPlaces(files, houses) {
  const byLetter = new Map(); // fileOf(key) → houses, so a given address only scans its own letter
  for (const house of houses) {
    const letter = fileOf(streetKey(house.name));
    if (!byLetter.has(letter)) byLetter.set(letter, []);
    byLetter.get(letter).push(house);
  }
  const seen = new Set();
  const places = [];
  for (const { name, stops, addresses } of files) {
    for (const stop of stops) {
      if (seen.has(stop.id)) continue;
      seen.add(stop.id);
      const { coordinates } = stop.location;
      const text = addresses[stop.id];
      let address = text ? givenAddress(text, byLetter) : null;
      let near = false;
      if (!address) {
        const house = nearestHouse(houses, coordinates, NEAR_HOUSE_M);
        if (house) [address, near] = [{ street: house.name, number: house.number, postcode: house.postcode }, true];
      }
      const district = districtOf(address?.postcode) ?? districtAround(houses, coordinates);
      const title = Object.fromEntries(Object.entries(stop.story).map(([language, story]) => [language, story.title]));
      places.push({
        id: stop.id,
        file: name,
        title,
        category: stop.category,
        coordinates,
        draft: stop.reviewStatus !== 'reviewed',
        ...(address && { street: address.street, number: address.number, near }),
        district,
      });
    }
  }
  return { format: PLACES_FORMAT, version: PLACES_VERSION, places };
}

/** The address text each stop of a draft gives, by stop ID. Drafts that cannot be read give none. */
export function addressesIn(text) {
  try {
    const data = JSON.parse(text.replace(/^\uFEFF/, ''));
    const stops = data.walk?.stops ?? data.stops ?? [];
    return Object.fromEntries(stops.filter((stop) => typeof stop?.address === 'string').map(({ id, address }) => [id, address]));
  } catch {
    return {};
  }
}
