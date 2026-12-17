// Discover: articles of the Hungarian and English Wikipedia about places around a point chosen on the
// map. Wikipedia is asked only after a tap, and gets only that point and the radius, or the title of an
// article: never the live position, a stop or a walk. Article text is never copied into a stop; only
// the title, the place and the Wikidata ID are taken, with the article as the source. Only the opening
// of an article about an area may be copied, into a walk's `area`, with the article and its licence.
import { plainKey } from '../formats/address.js';
import { AREA_LICENCE } from '../formats/walk.js';
import { distanceMeters } from '../map/walkMath.js';

export const RADII = [250, 500, 1000];
export const DEFAULT_RADIUS = 500;
// Wikipedia is asked once, for the farthest. It gives the nearest places first, so the places within
// a smaller radius are all in that answer, and choosing another radius sends nothing.
export const SEARCH_RADIUS = RADII[RADII.length - 1];
export const SAME_PLACE_M = 30; // closer than this, a similar name may be the same place
export const LANGUAGES = ['hu', 'en'];
// Where articles are dense, as around the Castle District, even 100 do not reach 1 km. The answer then
// says how far they reach.
export const MOST_PER_LANGUAGE = 100;
const WAIT_MS = 15_000;
// Articles about a whole area, such as a part of town, a district or a county. Wikipedia's type is set
// by hand and is often missing or wrong, mostly in English, so one language saying so is enough. A
// wrong type only moves an article to the other list; the person chooses the area.
const AREA_TYPES = new Set(['city', 'country', 'state', 'adm1st', 'adm2nd', 'adm3rd']);
export const MOST_AREAS = 6;
export const LICENCE_URL = 'https://creativecommons.org/licenses/by-sa/4.0/';
const OPENING_CHARACTERS = 700; // whole paragraphs of an opening are kept up to this, the first always
const LONGEST_PASSAGE = 5000; // as in the walk format
const SHORTEST_TELLING_WORD = 5;
// Words in many names, which say nothing about whether two names mean the same place.
const COMMON_WORDS = new Set([
  'budapest', 'budai', 'utca', 'korut', 'templom', 'church', 'house', 'square', 'street', 'building',
  'epulet', 'iskola', 'school', 'kerulet', 'district', 'former', 'hajdani', 'egykori',
]);

const otherLanguage = (language) => (language === 'hu' ? 'en' : 'hu');
const isWikidata = (value) => typeof value === 'string' && /^Q[1-9]\d*$/.test(value);
const round = (degrees) => Number(degrees.toFixed(6));

/**
 * The request for one language. Only the point and the radius. The point is rounded to about 10 m, which
 * hardly changes the answer at 250 m or more, so a point chosen at the person's own position does not give it exactly.
 */
export function searchUrl(language, [lng, lat], radius) {
  const query = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    origin: '*', // an anonymous request, allowed from any page
    generator: 'geosearch',
    ggscoord: `${lat.toFixed(4)}|${lng.toFixed(4)}`,
    ggsradius: String(radius),
    ggslimit: String(MOST_PER_LANGUAGE),
    prop: 'coordinates|pageprops|description|langlinks|info',
    coprop: 'type',
    inprop: 'url',
    ppprop: 'wikibase_item',
    lllang: otherLanguage(language),
    llprop: 'url',
    colimit: 'max',
    lllimit: 'max',
  });
  return `https://${language}.wikipedia.org/w/api.php?${query}`;
}

/**
 * The places in one answer: { id, wikidata, coordinates, titles, urls, descriptions, isArea }, each with
 * the other language where the article links to it. Pages without a place are left out.
 */
export function readFound(answer, language) {
  const pages = Array.isArray(answer?.query?.pages) ? answer.query.pages : [];
  return pages.flatMap((page) => {
    const point = page.coordinates?.find(({ primary }) => primary) ?? page.coordinates?.[0];
    const ok = (value, limit) => Number.isFinite(value) && Math.abs(value) <= limit;
    if (typeof page.title !== 'string' || !ok(point?.lat, 90) || !ok(point?.lon, 180)) return [];
    const link = page.langlinks?.find(({ lang }) => lang === otherLanguage(language));
    const wikidata = isWikidata(page.pageprops?.wikibase_item) ? page.pageprops.wikibase_item : null;
    return [
      {
        id: wikidata ?? `${language}${page.pageid}`,
        wikidata,
        coordinates: [round(point.lon), round(point.lat)],
        titles: { [language]: page.title, ...(link?.title && { [link.lang]: link.title }) },
        urls: { [language]: page.fullurl ?? articleUrl(language, page.title), ...(link?.url && { [link.lang]: link.url }) },
        descriptions: typeof page.description === 'string' ? { [language]: page.description } : {},
        isArea: AREA_TYPES.has(point.type),
      },
    ];
  });
}

const articleUrl = (language, title) => `https://${language}.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(' ', '_'))}`;

/**
 * The places of all languages, each once: the same Wikidata ID is the same place. The first list
 * gives the position. Nearest to `center` first, with `meters`.
 */
export function mergeFound(lists, center) {
  const byId = new Map();
  for (const list of lists) {
    for (const place of list) {
      const known = byId.get(place.id);
      byId.set(
        place.id,
        known
          ? {
              ...known,
              titles: { ...place.titles, ...known.titles },
              urls: { ...place.urls, ...known.urls },
              descriptions: { ...place.descriptions, ...known.descriptions },
              isArea: known.isArea || place.isArea,
            }
          : place,
      );
    }
  }
  return [...byId.values()]
    .map((place) => ({ ...place, meters: Math.round(distanceMeters(center, place.coordinates)) }))
    .sort((a, b) => a.meters - b.meters);
}

/**
 * Asks both Wikipedias. Gives { places, reach, missing }, or throws when neither answered within 15
 * seconds. `reach`: up to here the places are complete; an answer with the most places Wikipedia gives
 * at once ends at its farthest place. `missing`: the languages that did not answer.
 */
export async function lookAround(point, radius, request = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), WAIT_MS);
  try {
    const answers = await Promise.allSettled(
      LANGUAGES.map(async (language) => {
        const reply = await request(searchUrl(language, point, radius), { signal: controller.signal });
        if (!reply.ok) throw new Error(`${language}.wikipedia.org: ${reply.status}`);
        const answer = await reply.json();
        if (answer?.error) throw new Error(`${language}.wikipedia.org: ${answer.error.code}`);
        const found = readFound(answer, language);
        const full = (answer.query?.pages?.length ?? 0) >= MOST_PER_LANGUAGE;
        return { found, reach: full ? Math.max(0, ...found.map((place) => Math.floor(distanceMeters(point, place.coordinates)))) : radius };
      }),
    );
    const read = answers.filter(({ status }) => status === 'fulfilled').map(({ value }) => value);
    if (!read.length) throw answers[0].reason;
    return {
      places: mergeFound(read.map(({ found }) => found), point),
      reach: Math.min(radius, ...read.map(({ reach }) => reach)),
      missing: LANGUAGES.filter((language, index) => answers[index].status === 'rejected'),
    };
  } finally {
    clearTimeout(timer);
  }
}

/** The nearest articles about an area, for a walk's `area`. */
export const areasNear = (places) => places.filter(({ isArea }) => isArea).slice(0, MOST_AREAS);

/** The request for the opening of one article. Only its title is sent. */
export function openingUrl(language, title) {
  const query = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    origin: '*',
    prop: 'extracts|info',
    exintro: '1',
    explaintext: '1',
    inprop: 'url',
    redirects: '1',
    titles: title,
  });
  return `https://${language}.wikipedia.org/w/api.php?${query}`;
}

/**
 * The opening of the article in an answer: { title, url, text, shortened }, or null when there is
 * none. Whole paragraphs are kept while they fit in 700 characters, and always the first, so no
 * sentence is ever cut. `shortened` says that paragraphs were left out.
 */
export function readOpening(answer, language) {
  const page = answer?.query?.pages?.[0];
  if (!page || page.missing || typeof page.extract !== 'string' || typeof page.title !== 'string') return null;
  const paragraphs = page.extract
    .split(/\n+/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  if (!paragraphs.length || paragraphs[0].length > LONGEST_PASSAGE) return null;
  const kept = [paragraphs[0]];
  for (const paragraph of paragraphs.slice(1)) {
    if ([...kept, paragraph].join('\n\n').length > OPENING_CHARACTERS) break;
    kept.push(paragraph);
  }
  return {
    title: page.title,
    url: page.fullurl ?? articleUrl(language, page.title),
    text: kept.join('\n\n'),
    shortened: kept.length < paragraphs.length,
  };
}

// The openings asked for while the app runs, so a card opened again asks nothing. A failure is forgotten.
const openings = new Map();

function openingIn(language, title, request) {
  const key = `${language}:${title}`;
  if (!openings.has(key)) {
    const asking = (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), WAIT_MS);
      try {
        const reply = await request(openingUrl(language, title), { signal: controller.signal });
        if (!reply.ok) throw new Error(`${language}.wikipedia.org: ${reply.status}`);
        const answer = await reply.json();
        if (answer?.error) throw new Error(`${language}.wikipedia.org: ${answer.error.code}`);
        return readOpening(answer, language);
      } finally {
        clearTimeout(timer);
      }
    })();
    openings.set(key, asking);
    asking.catch(() => openings.delete(key));
  }
  return openings.get(key);
}

/**
 * The opening of an area article in each language it has, in the shape a walk's `area` stores: the
 * text, the articles as sources, the languages shortened, and the licence. null when no language has
 * an opening; throws when none could be asked.
 */
export async function lookUpOpening(place, today = new Date(), request = fetch) {
  const languages = LANGUAGES.filter((language) => place.titles[language]);
  const answers = await Promise.allSettled(languages.map((language) => openingIn(language, place.titles[language], request)));
  const found = languages
    .map((language, index) => ({ language, opening: answers[index].status === 'fulfilled' ? answers[index].value : null }))
    .filter(({ opening }) => opening);
  if (!found.length) {
    const failure = answers.find(({ status }) => status === 'rejected');
    if (failure) throw failure.reason;
    return null;
  }
  return {
    text: Object.fromEntries(found.map(({ language, opening }) => [language, opening.text])),
    sources: found.map(({ language, opening }, index) => ({
      id: `w${index + 1}`,
      title: `Wikipedia: ${opening.title}`.slice(0, 200),
      url: opening.url,
      language,
      accessedOn: dayOf(today),
    })),
    shortened: found.filter(({ opening }) => opening.shortened).map(({ language }) => language),
    licence: AREA_LICENCE,
  };
}

/** The found places within `radius` metres of the point. */
export const within = (places, radius) => places.filter(({ meters }) => meters <= radius);

const tellingWords = (title) =>
  plainKey(title)
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= SHORTEST_TELLING_WORD && !COMMON_WORDS.has(word));

/** Names that may mean the same place: one holds the other, or they share a telling word. */
export function similarNames(a, b) {
  const [x, y] = [plainKey(a), plainKey(b)];
  if (Math.min(x.length, y.length) < SHORTEST_TELLING_WORD) return false;
  if (x.includes(y) || y.includes(x)) return true;
  const words = new Set(tellingWords(a));
  return tellingWords(b).some((word) => words.has(word));
}

/**
 * Whether a found place is already a stop. `mine`: the person's stops as showStop() gives them;
 * `places`: the stops of the app, as in places.json. { have } when one of the person's stops has
 * the same Wikidata ID, { maybe } for a similar name within SAME_PLACE_M, or {}; each with `title`,
 * the stop's names by language. Only said, never merged.
 */
export function knownAs(place, mine, places) {
  const titlesOf = (stop) => Object.fromEntries(Object.entries(stop.story).map(([language, { title }]) => [language, title]));
  const have = place.wikidata && mine.find((stop) => stop.externalIds?.wikidata === place.wikidata);
  if (have) return { have: { id: have.id, title: titlesOf(have) } };
  const names = Object.values(place.titles);
  const candidates = [
    ...mine.map((stop) => ({ id: stop.id, title: titlesOf(stop), coordinates: stop.location.coordinates })),
    ...places.map((entry) => ({ id: entry.id, title: entry.title, coordinates: entry.coordinates })),
  ];
  const maybe = candidates.find(
    (stop) =>
      distanceMeters(place.coordinates, stop.coordinates) <= SAME_PLACE_M &&
      Object.values(stop.title).some((title) => names.some((name) => similarNames(name, title))),
  );
  return maybe ? { maybe: { id: maybe.id, title: maybe.title } } : {};
}

/** The day as YYYY-MM-DD, in the time of the device. */
export const dayOf = (date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-');

/**
 * The stop made from a found place, for check(stopContent, …). The person wrote the texts in `form`;
 * the place gives the position and the Wikidata ID, and its articles are the sources of the title.
 */
export function foundStopContent(place, form, today) {
  const languages = LANGUAGES.filter((language) => place.urls[language]);
  return {
    category: form.category,
    location: { type: 'Point', coordinates: place.coordinates },
    visitMinutes: form.visitMinutes === '' ? undefined : Number(form.visitMinutes),
    reviewStatus: 'draft',
    ...(place.wikidata && { externalIds: { wikidata: place.wikidata } }),
    story: { [form.language]: { title: form.title, whatToLookFor: form.whatToLookFor, whyItMatters: form.whyItMatters } },
    sources: languages.map((language, index) => ({
      id: `s${index + 1}`,
      title: `Wikipedia: ${place.titles[language]}`.slice(0, 200),
      url: place.urls[language],
      language,
      accessedOn: dayOf(today),
      supports: ['title'],
    })),
  };
}

/** What `Copy the details` puts on the clipboard: names, links and place, to write the stop later. */
export function detailsText(place) {
  const [lng, lat] = place.coordinates;
  return [
    ...LANGUAGES.filter((language) => place.titles[language]).map((language) => place.titles[language]),
    ...(place.wikidata ? [`Wikidata: https://www.wikidata.org/wiki/${place.wikidata}`] : []),
    ...LANGUAGES.filter((language) => place.urls[language]).map((language) => place.urls[language]),
    `${lat}, ${lng}`,
  ].join('\n');
}
