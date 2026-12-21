// The Places screen: every stop of the app and of the person, by district and street, with a search.
// The list of the app's stops is public/catalogue/places.json, made by `npm run build-catalogue`.
// Streets and addresses typed in are looked up in the address list that comes with the app; nothing
// goes online. The position, for `Nearest to me`, only comes in as an argument and is kept nowhere.
import { districtOf, fileOf, findAddress, housesOf, metersBetween, plainKey, readAddress, streetKey } from '../formats/address.js';
import { pickText } from '../i18n/story.js';
import { loadAddresses } from './addressList.js';
import { isMadeUp, showStop } from './library.js';
import { CATEGORIES } from './planSettings.js';

const NEAR_ADDRESS_M = 600; // stops listed around an address typed in
const MOST_NEAR = 8;
const NEAR_STREET_M = 80; // stops listed beside a street typed in
const MOST_STREETS = 5; // streets suggested while typing
const SHORTEST_STREET_START = 3; // letters typed before streets are suggested
const FILES_KEPT = 3; // files of the address list kept in memory while typing

/** The two states a filter can show or hide. */
export const STATES = ['draft', 'checked'];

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

/**
 * The last word typed may be unfinished, so it is not read as a short form: "Attila u" also finds
 * "Attila út". A space or a dot after it finishes it.
 */
function asTyped(query, words, plain) {
  if (!words.length || /[\s.]$/.test(query)) return words;
  return [...words.slice(0, -1), plain.split(' ').at(-1)];
}

const typedWords = (query) => {
  const text = query.replace(/[^\p{L}\p{N}.]+/gu, ' ');
  return asTyped(query, wordsOf(text), plainKey(text.replace(/\./g, ' ')));
};

/** The start of a street key, as typed. */
const streetStart = (query) => asTyped(query, streetKey(query).split(' ').filter(Boolean), plainKey(query)).join(' ');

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
 * address or the place in words, and a district named must be the entry's.
 */
export function matchEntries(entries, query) {
  const { district, words } = readDistrict(typedWords(query));
  if (!district && !words.length) return entries;
  return entries.filter((entry) => {
    if (district && entry.district !== district) return false;
    const own = wordsOf([...Object.values(entry.titles), ...Object.values(entry.place ?? {}), entry.street ? `${entry.street} ${entry.number}` : ''].join(' '));
    return words.every((word) => own.some((candidate) => candidate.startsWith(word)));
  });
}

/** The entries of the kinds and states ticked in the filter. */
export function filterEntries(entries, { kinds = CATEGORIES, states = STATES } = {}) {
  return entries.filter((entry) => kinds.includes(entry.category) && states.includes(entry.draft ? 'draft' : 'checked'));
}

/** The entries with their distance from a point in `meters`, nearest first. */
export function byDistance(entries, coordinates) {
  return entries
    .map((entry) => ({ ...entry, meters: Math.round(metersBetween(coordinates, entry.coordinates)) }))
    .sort((a, b) => a.meters - b.meters);
}

/** Stops around a point, nearest first, each with `meters`. */
export function entriesNear(entries, coordinates, within = NEAR_ADDRESS_M, most = MOST_NEAR) {
  return byDistance(entries, coordinates)
    .filter(({ meters }) => meters <= within)
    .slice(0, most);
}

/**
 * The stops on a street, by house number, then those within 80 m of one of its houses, nearest
 * first and with `meters`. `street` comes from lookUpTyped().
 */
export function entriesOnStreet(entries, street, within = NEAR_STREET_M) {
  const on = [];
  const beside = [];
  for (const entry of entries) {
    if (entry.street && !entry.near && streetKey(entry.street) === street.key) {
      on.push(entry);
      continue;
    }
    let meters = Infinity;
    for (const house of street.houses) meters = Math.min(meters, metersBetween(entry.coordinates, house.coordinates));
    if (meters <= within) beside.push({ ...entry, meters: Math.round(meters) });
  }
  on.sort((a, b) => houseNumber(a.number) - houseNumber(b.number));
  beside.sort((a, b) => a.meters - b.meters);
  return [...on, ...beside];
}

const filesRead = new WeakMap(); // for each way of reading: the files of the address list read lately

/** A file of the address list. The last few stay in memory, so typing does not read them again. */
function addressFile(name, load) {
  if (!filesRead.has(load)) filesRead.set(load, new Map());
  const files = filesRead.get(load);
  const file =
    files.get(name) ??
    load(name).catch((error) => {
      files.delete(name); // the next search tries again
      throw error;
    });
  files.delete(name);
  files.set(name, file);
  if (files.size > FILES_KEPT) files.delete(files.keys().next().value);
  return file;
}

/** A street of the address list: its name as most houses give it, its districts and its houses. */
function streetOf(file, key) {
  const houses = housesOf(file, key);
  const counts = new Map();
  for (const { name } of houses) counts.set(name, (counts.get(name) ?? 0) + 1);
  const [name] = [...counts].reduce((most, one) => (one[1] > most[1] ? one : most), [key, 0]);
  const districts = [...new Set(houses.map(({ postcode }) => districtOf(postcode)).filter(Boolean))].sort((a, b) => a - b);
  return { key, name, districts, houses };
}

/**
 * A search looked up in the address list of the app; nothing is asked online. At most one of:
 * - address: { coordinates, label }, for a street with a house number that is in the list;
 * - street: { key, name, districts, houses }, when the text is a whole street name;
 * - streets: up to 5 streets whose names start with the text, as `street` is.
 */
export async function lookUpTyped(query, load = loadAddresses) {
  const none = { address: null, street: null, streets: [] };
  try {
    const wanted = readAddress(query);
    if (wanted) {
      const key = streetKey(wanted.street);
      const { found } = findAddress(housesOf(await addressFile(fileOf(key), load), key), wanted);
      return { ...none, address: found ?? null };
    }
    const start = streetStart(query);
    if (start.length < SHORTEST_STREET_START) return none;
    const file = await addressFile(fileOf(start), load);
    const key = streetKey(query);
    if (file[key]) return { ...none, street: streetOf(file, key) };
    const keys = Object.keys(file).filter((one) => one.startsWith(start));
    return { ...none, streets: keys.sort().slice(0, MOST_STREETS).map((one) => streetOf(file, one)) };
  } catch (error) {
    console.warn('The address list cannot be read.', error);
    return none;
  }
}
