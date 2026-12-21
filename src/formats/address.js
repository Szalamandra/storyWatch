// Addresses in walk and stops files: "1016 Budapest, Tigris utca 42" instead of coordinates.
// The list of addresses is made from OpenStreetMap by `npm run build-paths` (public/addresses/).
// Also runs in Node, for the build and for `npm run check-walk`, so nothing here may need a browser.

const PLACES = 1e5; // as in public/paths/: degrees × 100,000, about 1 m
export const SAME_PLACE_M = 150; // matches closer than this are one building, or neighbours
export const FAR_FROM_ADDRESS_M = 100;

// Short forms in Hungarian addresses, after accents are taken off.
const SHORT = { u: 'utca', krt: 'korut', rkp: 'rakpart', stny: 'setany', sgt: 'sugarut', ltp: 'lakotelep' };

/** Lower case, no accents, no dots, short forms written out: "Tigris u." and "tigris utca" are one street. */
export function streetKey(name) {
  return plainKey(name)
    .split(' ')
    .map((word) => SHORT[word] ?? word)
    .join(' ');
}

/** Like streetKey(), but short forms stay as they are: for a word that is still being typed. */
export function plainKey(name) {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\./g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .join(' ');
}

/** The district of a Budapest postcode: 1123 → 12. Null for any other postcode. */
export function districtOf(postcode) {
  const match = /^1(\d\d)\d$/.exec(postcode ?? '');
  const district = match && Number(match[1]);
  return district >= 1 && district <= 23 ? district : null;
}

/** "8/a", "8 A" and "8a." are one house number. */
export const numberKey = (number) => number.toLowerCase().replace(/[\s/.]/g, '');

/** The file in public/addresses/ that holds a street. */
export const fileOf = (key) => (/^[a-z]/.test(key) ? key[0] : '0');

/**
 * "1016 Budapest, Tigris utca 42" → { postcode: '1016', street: 'Tigris utca', number: '42' }.
 * The postcode and the town are optional. Null when there is no street or no house number.
 */
export function readAddress(text) {
  const { postcode, words } = readParts(text);
  const number = words.pop();
  if (!number || !/^\d/.test(number) || !words.length || !/\p{L}/u.test(words.join(''))) return null;
  return { postcode, street: words.join(' '), number: number.replace(/\.$/, '') };
}

/**
 * A street or square without a house number: "1013 Döbrentei tér" → { postcode: '1013', street: 'Döbrentei tér' }.
 * Null when there is a number (readAddress() reads that) or only one word.
 */
export function readStreet(text) {
  const { postcode, words } = readParts(text);
  if (words.length < 2 || /^\d/.test(words.at(-1)) || !/\p{L}/u.test(words.join(''))) return null;
  return { postcode, street: words.join(' ') };
}

/** The postcode, and the words of the street and the house number, without the town and the district. */
function readParts(text) {
  let postcode = null;
  // Parts between commas that only name the town or the district: "1016 Budapest", "Budapest I.",
  // "I. kerület". A street such as "XVI. utca" has its own part, so it keeps its number.
  const town = /^(?:(1\d{3})\s*)?(?:budapest\s*)?(?:[ivxl]+\.\s*(?:ker(?:ület|\.))?)?$/i;
  const parts = text.split(',').map((part) => part.trim()).filter(Boolean);
  const kept = parts.filter((part) => {
    const match = parts.length > 1 && part.match(town);
    if (match) postcode ??= match[1] ?? null;
    return !match;
  });
  const words = kept.join(' ').replace(/\s+\/\s*/g, '/').split(/\s+/).filter(Boolean);
  // Without commas: "1016 Budapest Tigris utca 42".
  if (/^1\d{3}$/.test(words[0] ?? '') && words.length > 2) postcode = words.shift();
  if (/^budapest$/i.test(words[0] ?? '') && words.length > 2) words.shift();
  // A letter written apart: "42 b" or "42 / b".
  if (words.length > 2 && /^\/?[a-z]\.?$/i.test(words.at(-1)) && /^\d+\/?$/.test(words.at(-2))) {
    const [digits, letter] = words.splice(-2, 2);
    words.push(`${digits}/${letter.replace(/[/.]/g, '')}`);
  }
  return { postcode, words };
}

/**
 * How well a house number in OpenStreetMap fits the one asked for: 'exact', 'range' or null.
 * OpenStreetMap writes some houses as "42-46" or "1;3". In a range of even or odd numbers,
 * only numbers on the same side of the street count.
 */
export function fits(osmNumber, wanted) {
  const key = numberKey(wanted);
  let best = null;
  for (const part of osmNumber.split(/[;,]/).map(numberKey)) {
    if (part === key) return 'exact';
    const range = part.match(/^(\d+)[a-z]?-(\d+)[a-z]?$/);
    if (!range || !/^\d+$/.test(key)) continue;
    const [from, to, number] = [Number(range[1]), Number(range[2]), Number(key)];
    const sameSide = from % 2 !== to % 2 || number % 2 === from % 2;
    if (number >= from && number <= to && sameSide) best = 'range';
  }
  return best;
}

export function metersBetween([lng1, lat1], [lng2, lat2]) {
  const x = (lng2 - lng1) * Math.cos((((lat1 + lat2) / 2) * Math.PI) / 180);
  return Math.hypot(x, lat2 - lat1) * 111_320;
}

/**
 * Finds an address among the houses of its street.
 * `houses` is [{ name, postcode, number, coordinates }], all with the same street key.
 * Returns { found: { coordinates, label } } or { problem, values }.
 */
export function findAddress(houses, { postcode, number }) {
  const inPostcode = postcode ? houses.filter((house) => !house.postcode || house.postcode === postcode) : houses;
  const plain = number.match(/^\d+/)[0];
  const tries = [
    (house) => fits(house.number, number) === 'exact',
    (house) => fits(house.number, number) === 'range',
    // "42/b" when OpenStreetMap only knows "42": the label shows what was found.
    (house) => plain !== numberKey(number) && fits(house.number, plain) !== null,
  ];
  for (const test of tries) {
    const matches = inPostcode.filter(test);
    if (!matches.length) continue;
    const [first] = matches;
    if (matches.some(({ coordinates }) => metersBetween(coordinates, first.coordinates) > SAME_PLACE_M)) {
      const postcodes = [...new Set(matches.map((house) => house.postcode).filter(Boolean))].sort();
      return { problem: 'addressInSeveralPlaces', values: { postcodes: postcodes.join(', ') } };
    }
    const label = `${first.name} ${first.number}${first.postcode ? `, ${first.postcode}` : ''}`;
    return { found: { coordinates: first.coordinates, label } };
  }
  return { problem: 'addressNotFound' };
}

// A square or a park is open in the middle; the middle of a street has to be on the street.
const OPEN_PLACES = new Set(['ter', 'korter', 'park', 'liget', 'kert']);

/**
 * The middle of a street or a square, for a place whose house is not known: a guess, always shown as one.
 * `houses` as for findAddress(). For a square or a park it is the middle of its houses, for a street the
 * house nearest to that middle, so the pin stays on the street. A name used in several districts needs a
 * postcode. Returns { found: { coordinates, label } } or { problem, values }.
 */
export function middleOfStreet(houses, { postcode }) {
  const here = postcode ? houses.filter((house) => !house.postcode || house.postcode === postcode) : houses;
  if (!here.length) return { problem: 'addressNotFound' };
  if (new Set(here.map((house) => districtOf(house.postcode)).filter(Boolean)).size > 1) {
    const postcodes = [...new Set(here.map((house) => house.postcode).filter(Boolean))].sort();
    return { problem: 'addressInSeveralPlaces', values: { postcodes: postcodes.join(', ') } };
  }
  const middle = [0, 1].map((axis) => {
    const mean = here.reduce((sum, { coordinates }) => sum + coordinates[axis], 0) / here.length;
    return Math.round(mean * PLACES) / PLACES;
  });
  const [{ name }] = here;
  if (OPEN_PLACES.has(streetKey(name).split(' ').at(-1))) return { found: { coordinates: middle, label: name } };
  const nearest = here.reduce((best, house) =>
    metersBetween(house.coordinates, middle) < metersBetween(best.coordinates, middle) ? house : best,
  );
  return { found: { coordinates: nearest.coordinates, label: name } };
}

/**
 * The stored form of one file in public/addresses/:
 * { [streetKey]: { [street name]: { [postcode or '']: [[number, x, y], ...] } } }
 * x and y are degrees × 100,000; after the first house of a list they count from the house before.
 */
export function packAddresses(houses) {
  const files = {};
  for (const { name, postcode, number, coordinates } of houses) {
    const key = streetKey(name);
    const file = (files[fileOf(key)] ??= {});
    const list = (((file[key] ??= {})[name] ??= {})[postcode ?? ''] ??= []);
    list.push([number, ...coordinates.map((degrees) => Math.round(degrees * PLACES))]);
  }
  for (const file of Object.values(files)) {
    for (const names of Object.values(file)) {
      for (const postcodes of Object.values(names)) {
        for (const list of Object.values(postcodes)) {
          list.sort((a, b) => parseInt(a[0], 10) - parseInt(b[0], 10) || a[1] - b[1]);
          for (let index = list.length - 1; index > 0; index -= 1) {
            list[index] = [list[index][0], list[index][1] - list[index - 1][1], list[index][2] - list[index - 1][2]];
          }
        }
      }
    }
  }
  return files;
}

/** The houses of one street from a file of public/addresses/, as findAddress() wants them. */
export function housesOf(file, key) {
  return Object.entries(file?.[key] ?? {}).flatMap(([name, postcodes]) =>
    Object.entries(postcodes).flatMap(([postcode, list]) => {
      let [x, y] = [0, 0];
      return list.map(([number, dx, dy]) => {
        [x, y] = [x + dx, y + dy];
        return { name, postcode: postcode || null, number, coordinates: [x / PLACES, y / PLACES] };
      });
    }),
  );
}

export const NEAR_HOUSE_M = 60; // a place without an address is shown "near" a house this close
const ADDRESS_FILES = ['0', ...'abcdefghijklmnopqrstuvwxyz'];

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
