// The list of places that `npm run build-catalogue` writes to public/catalogue/places.json: every stop
// of the app with its address and district, so the Places screen can list and search them without
// reading every catalogue file. Works out addresses only from public/addresses/; nothing goes online.
import {
  districtOf,
  fileOf,
  findAddress,
  metersBetween,
  NEAR_HOUSE_M,
  nearestHouse,
  readAddress,
  readAllHouses,
  readStreet,
  streetKey,
} from '../src/formats/address.js';

export { districtOf, NEAR_HOUSE_M, nearestHouse, readAllHouses };

export const PLACES_FORMAT = 'storywatch.places';
export const PLACES_VERSION = 1;
const DISTRICT_HOUSE_M = 150; // its district comes from the nearest house with a postcode, this close,
const DISTRICT_AREA_M = 600; // or else from all the houses this close, if they agree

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
  const wanted = readAddress(text) ?? readStreet(text);
  if (!wanted) return null;
  const key = streetKey(wanted.street);
  const onStreet = (byLetter.get(fileOf(key)) ?? []).filter((house) => streetKey(house.name) === key);
  const { found } = wanted.number ? findAddress(onStreet, wanted) : {};
  const house = found && onStreet.find(({ coordinates }) => coordinates === found.coordinates);
  return {
    street: house?.name ?? onStreet[0]?.name ?? wanted.street,
    number: wanted.number ?? '', // a street or square alone has none
    postcode: wanted.postcode ?? house?.postcode ?? null,
  };
}

/**
 * `files`: [{ name, stops, addresses }] as the catalogue lists them; `stops` with coordinates,
 * `addresses` the address text each stop ID had in its draft, `words` its `place` from placeWordsIn(),
 * `guesses` from placeAddresses(). `houses` from readAllHouses().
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
  for (const { name, stops, addresses, words = {}, guesses = {} } of files) {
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
        ...(words[stop.id] && { place: words[stop.id] }),
        ...(guesses[stop.id] && { guess: guesses[stop.id] }),
        district,
      });
    }
  }
  return { format: PLACES_FORMAT, version: PLACES_VERSION, places };
}

/** The address text each stop of a draft gives, by stop ID. Drafts that cannot be read give none. */
export const addressesIn = (text) => fieldIn(text, 'address', 'string');

/** The words each stop of a draft gives for its place, { en, hu }, by stop ID. */
export const placeWordsIn = (text) => fieldIn(text, 'place', 'object');

function fieldIn(text, field, type) {
  try {
    const data = JSON.parse(text.replace(/^\uFEFF/, ''));
    const stops = data.walk?.stops ?? data.stops ?? [];
    return Object.fromEntries(stops.filter((stop) => stop?.[field] && typeof stop[field] === type).map((stop) => [stop.id, stop[field]]));
  } catch {
    return {};
  }
}
