// A description of a walk that nobody wrote an overview for, such as a planned one. The app puts it together
// from what it knows: the route, the stops, their addresses and the styles their texts name. Nothing is invented
// and nothing is stored: it is worked out each time, so it follows the stops when they change.
import { useEffect, useState } from 'react';
import { pickText } from '../i18n/story.js';
import { strings } from '../i18n/strings.js';
import { walkTotals } from '../map/walkMath.js';
import { CATEGORIES } from './planSettings.js';
import { roman } from './places.js';
import { addressNear, addressOf, streetAndNumber } from './stopAddress.js';
import { findStyles, loadStyles, styleMatcher } from './styles.js';

/**
 * The description, in `language`. `addresses` are those of the stops, in order, and `startAddress` that of
 * a planned walk's start; any of them may be null. `styles` is the style guide.
 */
export function describeWalk(walk, { addresses, startAddress = null, styles = [] }, language) {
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
 * The description of `walk` in `language`, or null while the addresses and the style guide are read, and
 * for no walk. Everything it reads comes with the app; nothing is asked online.
 */
export function useWalkDescription(walk, language) {
  const [described, setDescribed] = useState({ walk: null, language: null, text: null });
  useEffect(() => {
    if (!walk) return undefined;
    let current = true;
    Promise.all([
      Promise.all(walk.stops.map((stop) => addressOf(stop))),
      walk.start ? addressNear(walk.start.coordinates) : null,
      loadStyles(),
    ])
      .then(([addresses, startAddress, styles]) => {
        if (current) setDescribed({ walk, language, text: describeWalk(walk, { addresses, startAddress, styles }, language) });
      })
      .catch((error) => console.warn('The walk cannot be described.', error));
    return () => {
      current = false;
    };
  }, [walk, language]);
  return walk && described.walk === walk && described.language === language ? described.text : null;
}
