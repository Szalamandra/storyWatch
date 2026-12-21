// StoryWatch-places.md in the project folder: every place of the app as tables by district, with a
// list of contents, for a person or another AI to look for missing places. `npm run build-catalogue`
// writes it each time, so it always follows the stops of the app. The app itself does not use it.

const KINDS = {
  residential: 'Residential building',
  church: 'Church',
  public: 'Public building',
  square: 'Square',
  park: 'Park',
  monument: 'Monument',
};
const NUMERALS = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];

const roman = (n) => {
  let out = '';
  for (const [value, letters] of NUMERALS) {
    for (; n >= value; n -= value) out += letters;
  }
  return out;
};
const cell = (text) => String(text ?? '').replace(/\|/g, '\\|');
const count = (n) => `${n} ${n === 1 ? 'place' : 'places'}`;
const titleOf = (title) => title.en ?? title.hu ?? '';
const anchor = (district) => (district ? `district-${district}` : 'no-district');
/** The address, or the place in words, or the nearest house. */
function whereOf({ street, number, near, place }) {
  const address = street && `${street} ${number}`.trim();
  if (address && !near) return address;
  if (place) return place.en ?? place.hu;
  return address ? `near ${address}` : '(none found)';
}
const heading = (district) => (district ? `District ${roman(district)} (${roman(district)}. kerület)` : 'No district');

/** The notes under "### Looked at but not written" in content/candidates.md, without bold marks. */
export function lookedAtIn(candidates) {
  const section = candidates.replace(/\r/g, '').split('### Looked at but not written')[1] ?? '';
  return section
    .split(/\n#/)[0] // up to the next heading
    .split('\n')
    .filter((line) => line.startsWith('- '))
    .map((line) => line.replace(/\*\*/g, ''));
}

/** The stops of a draft, as [{ title, address }]. A draft that cannot be read gives none. */
export function stopsIn(text) {
  try {
    const data = JSON.parse(text.replace(/^﻿/, ''));
    return (data.walk?.stops ?? data.stops ?? []).map((stop) => ({
      title: stop.story?.en?.title ?? stop.story?.hu?.title ?? stop.id,
      address: typeof stop.address === 'string' ? stop.address : null,
    }));
  } catch {
    return [];
  }
}

/**
 * The text of the file, with Windows line endings like the other files of the project. `places` and
 * `index` as buildCatalogue() makes them; `lookedAt` from lookedAtIn(); `leftOut` the drafts that are
 * not in the app, as [{ name, stops: stopsIn(), reasons }]; `today` a Date.
 */
export function placesList({ places, index, lookedAt, leftOut, today }) {
  const collator = new Intl.Collator('hu');
  const number = (text) => parseInt(text, 10) || 0;
  const sorted = [...places.places].sort(
    (a, b) =>
      (a.district ?? 99) - (b.district ?? 99) ||
      Number(!a.street) - Number(!b.street) ||
      collator.compare(a.street ?? '', b.street ?? '') ||
      number(a.number) - number(b.number) ||
      collator.compare(titleOf(a.title), titleOf(b.title)),
  );
  const districts = [...new Set(sorted.map((place) => place.district ?? null))];
  const inDistrict = (district) => sorted.filter((place) => (place.district ?? null) === district);
  const walks = index.files.filter(({ kind }) => kind === 'walk');
  const date = today.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

  const lines = [
    '# StoryWatch: the places already in the app',
    '',
    `Made on ${date} by \`npm run build-catalogue\`, from the list the app itself uses (public/catalogue/places.json): ${count(sorted.length)}. Do not edit it by hand: the next build writes it again.`,
    '',
    '## Contents',
    '',
    '- [For the reader of this list](#for-the-reader)',
  ];
  for (const district of districts) {
    const here = inDistrict(district);
    const streets = [...new Set(here.filter((place) => place.street).map((place) => place.street))];
    const without = here.length - here.filter((place) => place.street).length;
    lines.push(`- [${heading(district)}](#${anchor(district)}): ${count(here.length)}`);
    if (streets.length) lines.push(`  - Streets: ${streets.join(', ')}`);
    if (without) lines.push(`  - Without an address: ${without}`);
  }
  lines.push('- [Walks in the app](#walks)', '- [Already looked at](#looked-at)');

  lines.push(
    '',
    '<a id="for-the-reader"></a>',
    '',
    '## For the reader of this list',
    '',
    'StoryWatch is a phone app for self-guided walks about architecture and history in Budapest, in English and Hungarian. Each place is a stop on a walk: something you can stand in front of and look at from the street. So far most places are on the Buda side, in districts I, II, III, XI and XII.',
    '',
    'The tables below list every place that is already in the app, by district, then street and house number.',
    '',
    '**What is wanted back:** places that are missing. Buildings, churches, public buildings, squares, parks and monuments that are worth a stop, especially in districts I, II, III, XI and XII. For each one, please give:',
    '',
    '- the name in Hungarian, and in English if there is one;',
    '- the address with a house number (or the nearest one), and the district;',
    '- one or two sentences on what makes it worth stopping for, and what can be seen from the street;',
    '- at least one source link that you opened yourself and that supports what you say. A Wikipedia page is welcome, but please also give a source that is not Wikipedia.',
    '',
    'Please also say if an address or a name in the list looks wrong. Leave out the places under "Already looked at", unless you have a new source for them.',
    '',
    '**How to read the tables:**',
    '',
    '- "near Attila út 11" means that the place has no address of its own, such as a park or a monument; the address is the nearest house.',
    '- Words such as "over the Danube" say where a place without a street is.',
    '- "(guess)" means that the exact place is not known: the pin stands in the middle of the street or square, or where the place probably is.',
    '- The coordinates are latitude, longitude.',
    '- "Draft" means that the facts of the place are not yet checked by the owner of the app.',
    '- Places that the owner added on the phone are not in this list.',
  );

  for (const district of districts) {
    const here = inDistrict(district);
    lines.push('', `<a id="${anchor(district)}"></a>`, '', `## ${heading(district)}, ${count(here.length)}`, '');
    lines.push('| Address | English name | Hungarian name | Kind | Coordinates |', '|---|---|---|---|---|');
    for (const place of here) {
      const address = whereOf(place) + (place.guess ? ' (guess)' : '');
      const kind = `${KINDS[place.category] ?? place.category}${place.draft ? ', draft' : ''}`;
      const [lng, lat] = place.coordinates;
      lines.push(
        `| ${cell(address)} | ${cell(place.title.en)} | ${cell(place.title.hu)} | ${kind} | ${lat.toFixed(5)}, ${lng.toFixed(5)} |`,
      );
    }
  }

  lines.push('', '<a id="walks"></a>', '', '## Walks in the app', '', 'Some of the places above are joined into walks:', '');
  for (const walk of walks) lines.push(`- ${walk.title.en ?? walk.title.hu} (${walk.title.hu ?? walk.title.en}), ${walk.stops} stops`);
  if (!walks.length) lines.push('- None yet.');

  lines.push('', '<a id="looked-at"></a>', '', '## Already looked at', '');
  lines.push('These were looked at but are not in the app yet, mostly because a second source was missing:', '');
  lines.push(...lookedAt);
  for (const { name, stops, reasons } of leftOut) {
    const why = reasons.join('; ');
    if (!stops.length) lines.push(`- The draft ${name}: written, but left out of the app: ${why}`);
    for (const { title, address } of stops) {
      lines.push(`- ${title}${address ? ` (${address})` : ''}: written, but left out of the app: ${why}`);
    }
  }
  if (!lookedAt.length && !leftOut.length) lines.push('- Nothing yet.');
  lines.push('');
  return lines.join('\r\n');
}
