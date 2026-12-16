// The Places screen: every stop of the app and of the person, by district and street, with a search.
// The list of the app's stops is public/catalogue/places.json, made by `npm run build-catalogue`.
// An address typed in is looked up in the address list that comes with the app; nothing goes online.
import { fileOf, findAddress, housesOf, metersBetween, readAddress, streetKey } from '../formats/address.js';
import { pickText } from '../i18n/story.js';
import { loadAddresses } from './addressList.js';
import { isMadeUp, showStop } from './library.js';

const NEAR_ADDRESS_M = 600; // stops listed around an address typed in
const MOST_NEAR = 8;

let loading = null;

/** The places of the app: [] when the list cannot be read. Read once. */
export function loadPlaces() {
  loading ??= fetch(`${import.meta.env.BASE_URL}catalogue/places.json`)
    .then((reply) => {
      if (!reply.ok) throw new Error(`catalogue/places.json: ${reply.status}`);
      return reply.json();
    })
    .then((data) => (Array.isArray(data?.places) ? data.places : []))
    .catch((error) => {
      console.warn('The list of places cannot be read.', error);
      loading = null; // the next opening tries again
      return [];
    });
  return loading;
}

const NUMERALS = [
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

/** 12 → XII */
export function roman(number) {
  let left = number;
  let result = '';
  for (const [value, letters] of NUMERALS) {
    while (left >= value) {
      result += letters;
      left -= value;
    }
  }
  return result;
}

/**
 * The entries of the screen: the app's places, with the person's edited title where the stop is in
 * the library, then the person's own stops that the app does not have (`mine: true`, no address).
 * Made-up stops are left out, as beside a walk. Each entry:
 * { id, file, titles, category, coordinates, draft, street, number, near, district, mine }
 */
export function placeEntries(places, library) {
  const records = new Map(library.stops.map((record) => [record.id, record]));
  const fromApp = places.map((place) => {
    const record = records.get(place.id);
    if (!record) return { ...place, titles: place.title, mine: false };
    const stop = showStop(record);
    return { ...place, titles: titlesOf(stop), draft: stop.reviewStatus !== 'reviewed', mine: false };
  });
  const known = new Set(places.map(({ id }) => id));
  const own = library.stops
    .filter(({ id }) => !known.has(id) && !isMadeUp(library, id))
    .map((record) => {
      const stop = showStop(record);
      return {
        id: stop.id,
        file: null,
        titles: titlesOf(stop),
        category: stop.category,
        coordinates: stop.location.coordinates,
        draft: stop.reviewStatus !== 'reviewed',
        district: null,
        mine: true,
      };
    });
  return [...fromApp, ...own];
}

const titlesOf = (stop) =>
  Object.fromEntries(Object.entries(stop.story).flatMap(([language, story]) => (story?.title ? [[language, story.title]] : [])));

/** The title to show, and its language. */
export const titleOf = (entry, language) => {
  const { text, language: shown } = pickText(entry.titles, language);
  return { text, language: shown };
};

const collator = new Intl.Collator('hu');
const houseNumber = (number) => parseInt(number, 10) || 0;

/** Sorted for the list: by district, then street and house number, then title. */
export function sortEntries(entries, language) {
  return [...entries].sort(
    (a, b) =>
      (a.district ?? 99) - (b.district ?? 99) ||
      Number(!a.street) - Number(!b.street) ||
      collator.compare(a.street ?? '', b.street ?? '') ||
      houseNumber(a.number) - houseNumber(b.number) ||
      collator.compare(titleOf(a, language).text, titleOf(b, language).text),
  );
}

/** [{ district, entries }] in order; the person's own stops come last, with district null. */
export function groupByDistrict(sorted) {
  const groups = [];
  for (const entry of sorted) {
    const key = entry.mine ? 'mine' : entry.district;
    if (groups.at(-1)?.key !== key) groups.push({ key, district: entry.mine ? null : entry.district, mine: entry.mine, entries: [] });
    groups.at(-1).entries.push(entry);
  }
  return groups;
}

// "XII. kerület", "12. ker." and "District XII" choose a district.
const DISTRICT_WORDS = new Set(['kerulet', 'ker', 'district']);
const DISTRICT_NAMES = new Map(Array.from({ length: 23 }, (_, index) => [roman(index + 1).toLowerCase(), index + 1]));

/** Words as the search compares them: no accents, capitals or punctuation; `u.` counts as `utca`. */
const wordsOf = (text) => streetKey(text.replace(/[^\p{L}\p{N}]+/gu, ' ')).split(' ').filter(Boolean);

/** The district a search names, and the other words. */
function readDistrict(words) {
  const at = words.findIndex((word) => DISTRICT_WORDS.has(word));
  if (at < 0) return { district: null, words };
  for (const other of [at - 1, at + 1]) {
    const word = words[other] ?? '';
    const district = /^\d+$/.test(word) ? Number(word) : DISTRICT_NAMES.get(word);
    if (district >= 1 && district <= 23) return { district, words: words.filter((_, index) => index !== at && index !== other) };
  }
  return { district: null, words };
}

/**
 * Entries that fit a search: every word typed starts a word of a title (in any language) or of the
 * address, and a district named must be the entry's.
 */
export function matchEntries(entries, query) {
  const { district, words } = readDistrict(wordsOf(query));
  if (!district && !words.length) return entries;
  return entries.filter((entry) => {
    if (district && entry.district !== district) return false;
    const own = wordsOf([...Object.values(entry.titles), entry.street ? `${entry.street} ${entry.number}` : ''].join(' '));
    return words.every((word) => own.some((candidate) => candidate.startsWith(word)));
  });
}

/** Stops around a point, nearest first, each with `meters`. */
export function entriesNear(entries, coordinates, within = NEAR_ADDRESS_M, most = MOST_NEAR) {
  return entries
    .map((entry) => ({ ...entry, meters: Math.round(metersBetween(coordinates, entry.coordinates)) }))
    .filter(({ meters }) => meters <= within)
    .sort((a, b) => a.meters - b.meters)
    .slice(0, most);
}

/**
 * An address typed in, looked up in the address list of the app: { coordinates, label }, or null
 * when the text is not an address with a house number or the address is not in the list.
 */
export async function findTypedAddress(query, load = loadAddresses) {
  const wanted = readAddress(query);
  if (!wanted) return null;
  const key = streetKey(wanted.street);
  try {
    const { found } = findAddress(housesOf(await load(fileOf(key)), key), wanted);
    return found ?? null;
  } catch (error) {
    console.warn('The address list cannot be read.', error);
    return null;
  }
}
