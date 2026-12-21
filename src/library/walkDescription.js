// A description of a walk that nobody wrote an overview for, such as a planned one. The app puts it together
// from what it knows: the route, the stops, their addresses and the styles their texts name, and adds the texts of
// the area guide for the neighbourhoods it goes through. Nothing is invented and nothing is stored: it is worked
// out each time, so it follows the stops when they change.
import { useEffect, useState } from 'react';
import { pickText } from '../i18n/story.js';
import { strings } from '../i18n/strings.js';
import { walkTotals } from '../map/walkMath.js';
import { areasOf, loadAreas } from './areas.js';
import { CATEGORIES } from './planSettings.js';
import { loadPlaces, roman } from './places.js';
import { addressNear, addressOf, streetAndNumber } from './stopAddress.js';
import { findStyles, loadStyles, styleMatcher } from './styles.js';

/**
 * The description, in `language`. `addresses` are those of the stops, in order, and `startAddress` that of
 * a planned walk's start; any of them may be null. `areas` are the areas to name, in the order of the walk, and
 * `styles` is the style guide.
 */
export function describeWalk(walk, { addresses, startAddress = null, areas = [], styles = [] }, language) {
  const words = strings[language].walkDescription;
  const list = (items) => new Intl.ListFormat(words.locale, { type: 'conjunction' }).format(items);
  const totals = walkTotals(walk);
  const sentences = [];

  const time = words.duration(totals.walkingMinutes + totals.visitMinutes);
  if (totals.kilometers) {
    const kilometers = new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(totals.kilometers);
    sentences.push(words.length(kilometers, walk.route.climb ?? null, time));
  } else {
    sentences.push(words.atStops(time));
  }

  const districts = [...new Set(addresses.map((address) => address?.district).filter(Boolean))].sort((a, b) => a - b);
  if (districts.length) sentences.push(words.districts(districts.map(roman), list));

  if (areas.length) sentences.push(words.areas(list(areas.map(({ text }) => text[language].title))));

  // A planned walk starts where the person chose, a walk of a file at its first stop.
  const start = where(walk.start ? startAddress : addresses[0], language);
  const end = where(addresses.at(-1), language);
  if (walk.shape === 'loop') {
    if (start) sentences.push(words.startAndEnd(start));
  } else {
    if (start) sentences.push(words.start(start));
    if (end && end !== start) sentences.push(words.end(end));
  }

  const counts = CATEGORIES.map((category) => [category, walk.stops.filter((stop) => stop.category === category).length]);
  const kinds = counts.filter(([, count]) => count > 0).map(([category, count]) => words.kind(category, count));
  if (kinds.length) sentences.push(words.onTheWay(list(kinds)));

  const named = namedStyles(walk.stops, styles, language);
  if (named.length) sentences.push(words.styles(list(named)));

  const drafts = walk.stops.filter((stop) => stop.reviewStatus !== 'reviewed').length;
  if (drafts) sentences.push(words.drafts(drafts, walk.stops.length));

  return sentences.join(' ');
}

/** "Attila út 11", "near Attila út 11", or null without a street. */
function where(address, language) {
  const street = streetAndNumber(address);
  if (!street) return null;
  return address.near ? strings[language].nearAddress(street) : street;
}

/** The titles, in `language`, of the styles named in the stops' What to look for, first mention first. */
function namedStyles(stops, styles, language) {
  const found = new Map();
  for (const stop of stops) {
    const story = pickText(stop.story, language);
    const matcher = styleMatcher(styles, story.language);
    for (const { style } of findStyles(story.text.whatToLookFor, matcher)) {
      if (!found.has(style.id)) found.set(style.id, (style.text[language] ?? style.text.en).title);
    }
  }
  return [...found.values()];
}

/**
 * The description of `walk` in `language`, { text, areas }, or null while what it needs is read, and for no
 * walk. `areas` are those of the area guide whose texts go with the walk: [] when it has none. They are known
 * first; `text` is '' until the addresses are read too. Everything comes with the app; nothing is asked online.
 */
export function useWalkDescription(walk, language) {
  const [described, setDescribed] = useState({ walk: null, language: null, description: null });
  useEffect(() => {
    if (!walk) return undefined;
    let current = true;
    const show = (description) => current && setDescribed({ walk, language, description });
    const describe = async () => {
      let told = [];
      try {
        const [guide, places] = await Promise.all([loadAreas(), loadPlaces()]);
        const areas = areasOf(walk.stops, guide, places);
        told = areas.told;
        show({ text: '', areas: told }); // the address list for the rest takes seconds the first time
        const [addresses, startAddress, styles] = await Promise.all([
          Promise.all(walk.stops.map((stop) => addressOf(stop))),
          walk.start ? addressNear(walk.start.coordinates) : null,
          loadStyles(),
        ]);
        show({ text: describeWalk(walk, { addresses, startAddress, areas: areas.named, styles }, language), areas: told });
      } catch (error) {
        console.warn('The walk cannot be described.', error);
        show({ text: '', areas: told });
      }
    };
    describe();
    return () => {
      current = false;
    };
  }, [walk, language]);
  return walk && described.walk === walk && described.language === language ? described.description : null;
}
