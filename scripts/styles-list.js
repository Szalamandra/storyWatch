// StoryWatch-styles.md in the project folder: the style notes the app has, where the stops and areas name
// them, and style words in the stops that no note covers yet, for a person or another AI to write the
// missing notes. `npm run build-catalogue` writes it each time, next to StoryWatch-places.md. The app itself
// does not use it.
import { findStyles, styleMatcher } from '../src/library/styles.js';

const LANGUAGES = ['en', 'hu'];
const AREA_TEXTS = ['history', 'architecture', 'lookOutFor'];
const NUMERALS = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];

/**
 * Style words to look for in the stops that have no note yet. Written like the `names` of
 * content/styles.json: whole words, a `*` lets a word go on with letters. A word that a note of the app
 * already finds at the same place is not listed, so a word drops out by itself once its note is written.
 */
const UNCOVERED = [
  { title: 'Art Deco', en: ['Art Deco'], hu: ['art deco*', 'art déco*', 'art decó*'] },
  { title: 'Bauhaus', en: ['Bauhaus'], hu: ['Bauhaus*'] },
  { title: 'Modernism', en: ['modernist', 'modernism', 'modern movement', 'International Style'], hu: ['modernista*', 'modernizmus*', 'nemzetközi stílus*'] },
  { title: 'Expressionism', en: ['expressionist', 'expressionism'], hu: ['expresszionista*', 'expresszionizmus*'] },
  { title: 'Organic architecture', en: ['organic architecture', 'organic style'], hu: ['organikus*'] },
  { title: 'Brutalism', en: ['brutalist', 'brutalism'], hu: ['brutalista*', 'brutalizmus*'] },
  { title: 'Socialist realism', en: ['socialist realism', 'socialist realist', 'socialist-realist'], hu: ['szocreál*', 'szocialista realizmus*', 'szocialista realista*'] },
  { title: 'Postmodernism', en: ['postmodern', 'postmodernism', 'post-modern'], hu: ['posztmodern*'] },
  { title: 'Moorish', en: ['Moorish', 'neo-Moorish', 'Moorish Revival'], hu: ['mór stílus*', 'mór-bizánci*', 'neomór*', 'móros*'] },
  { title: 'Byzantine', en: ['Byzantine', 'neo-Byzantine'], hu: ['bizánci*', 'neobizánci*'] },
  { title: 'Ottoman architecture', en: ['Ottoman architecture', 'Ottoman style', 'Ottoman-style'], hu: ['oszmán építészet*', 'oszmán stílus*', 'török építészet*'] },
  { title: 'Rococo', en: ['Rococo'], hu: ['rokokó*'] },
  { title: 'Mannerism', en: ['Mannerist', 'Mannerism'], hu: ['manierista*', 'manierizmus*'] },
  { title: 'Empire style', en: ['Empire style'], hu: ['empire stílus*', 'empír*'] },
  { title: 'Biedermeier', en: ['Biedermeier'], hu: ['biedermeier*'] },
  { title: 'Palladian', en: ['Palladian'], hu: ['palladiánus*', 'palladiói*'] },
  { title: 'Tudor style', en: ['Tudor style', 'Tudor Revival', 'Tudor-style'], hu: ['Tudor-stílus*', 'tudor stílus*'] },
  { title: 'Hungarian national style', en: ['national style', 'national romantic', 'national romanticism'], hu: ['nemzeti stílus*', 'nemzeti romantika*', 'magyaros stílus*'] },
  { title: 'Late modern', en: ['late modern', 'late modernism'], hu: ['késő modern*', 'későmodern*'] },
].map((word, index) => ({
  id: `uncovered-${index}`,
  names: { en: word.en, hu: word.hu },
  text: { en: { title: word.title }, hu: { title: word.title } },
}));

const roman = (n) => {
  let out = '';
  for (const [value, letters] of NUMERALS) {
    for (; n >= value; n -= value) out += letters;
  }
  return out;
};
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const titleOf = (text) => text?.en?.title ?? text?.hu?.title ?? '';
const stopTitle = (stop) => titleOf(stop.story) || stop.id;
const code = (names) => names.map((name) => `\`${name}\``).join(', ');
const anchor = (id) => `style-${id}`;
const districtName = (district) => (district ? `District ${roman(district)}` : 'No district');
const oneLine = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();

/** The sentence of `text` that holds the character at `at`. */
function sentenceAt(text, at) {
  const before = text.slice(0, at).search(/[.!?]\s+[^.!?]*$/);
  const start = before < 0 ? 0 : before + text.slice(before).search(/\s/) + 1;
  const after = text.slice(at).search(/[.!?](\s|$)/);
  return oneLine(text.slice(start, after < 0 ? text.length : at + after + 1));
}

/** The styles a text names: [{ id, at, language }], one per place in the text. */
function stylesIn(text, matchers) {
  return LANGUAGES.flatMap((language) =>
    findStyles(text?.[language], matchers[language]).map(({ start, end, style }) => ({ id: style.id, start, end, language })),
  );
}

/**
 * The text of the file, with Windows line endings like the other files of the project.
 * `styles`: the styles of content/styles.json as readStyles() gives them, or null when the guide is
 * missing or left out; `styleProblems`: why, as lines. `stops`: the stops of the app. `areas`: the areas
 * of content/areas.json, or [] without them. `places`: the list of places.json, for the districts.
 * `today`: a Date.
 */
export function stylesList({ styles, styleProblems = [], stops, areas, places, today }) {
  const date = today.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const own = styles ?? [];
  const matchers = Object.fromEntries(LANGUAGES.map((language) => [language, styleMatcher(own, language)]));
  const extra = Object.fromEntries(LANGUAGES.map((language) => [language, styleMatcher(UNCOVERED, language)]));
  const district = new Map(places.map((place) => [place.id, place.district ?? null]));

  // Which styles each stop names in "What to look for", in either language.
  const named = new Map(
    stops.map((stop) => {
      const texts = Object.fromEntries(LANGUAGES.map((language) => [language, stop.story?.[language]?.whatToLookFor]));
      return [stop.id, new Set(stylesIn(texts, matchers).map(({ id }) => id))];
    }),
  );
  const stopsNaming = (id) => stops.filter((stop) => named.get(stop.id).has(id));
  const tally = (ids) => {
    const counts = new Map();
    for (const id of ids) for (const style of named.get(id) ?? []) counts.set(style, (counts.get(style) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1] || own.findIndex(({ id }) => id === a[0]) - own.findIndex(({ id }) => id === b[0]));
  };
  const styleTitle = (id) => titleOf(own.find((style) => style.id === id)?.text) || id;
  const tallyText = (counts) => (counts.length ? counts.map(([id, n]) => `${styleTitle(id)} ${n}`).join(', ') : 'none');

  // Style words that no note covers: found by the extra list, at a place where no note of the app is found.
  const uncovered = new Map();
  for (const stop of stops) {
    for (const language of LANGUAGES) {
      const text = stop.story?.[language]?.whatToLookFor;
      const covered = findStyles(text, matchers[language]);
      for (const { start, end, style } of findStyles(text, extra[language])) {
        if (covered.some((found) => found.start < end && start < found.end)) continue;
        const word = titleOf(style.text);
        if (!uncovered.has(word)) uncovered.set(word, new Map());
        const where = uncovered.get(word);
        if (!where.has(stop.id)) where.set(stop.id, { stop, sentences: [] });
        where.get(stop.id).sentences.push(`${language}: ${sentenceAt(text, start)}`);
      }
    }
  }

  const known = new Set(stops.map(({ id }) => id));
  const inAreas = new Set(areas.flatMap((area) => area.stops));
  const withoutArea = stops.filter(({ id }) => !inAreas.has(id));
  const withoutDistricts = [...new Set(withoutArea.map(({ id }) => district.get(id) ?? null))].sort((a, b) => (a ?? 99) - (b ?? 99));

  const lines = [
    '# StoryWatch: the style notes already in the app',
    '',
    styles
      ? `Made on ${date} by \`npm run build-catalogue\`, from content/styles.json: ${count(own.length, 'style')}, ${own.filter(({ reviewStatus }) => reviewStatus === 'reviewed').length} checked, and from the ${count(stops.length, 'stop')} of the app. Do not edit it by hand: the next build writes it again.`
      : `Made on ${date} by \`npm run build-catalogue\`. Do not edit it by hand: the next build writes it again.`,
  ];
  if (!styles) {
    lines.push('', '**The app has no style notes now:** content/styles.json is missing or did not pass its check.');
    for (const problem of styleProblems) lines.push(`- ${problem}`);
  }

  lines.push('', '## Contents', '', '- [For the reader of this list](#for-the-reader)', '- [The style notes of the app](#styles)');
  for (const style of own) lines.push(`  - [${titleOf(style.text)}](#${anchor(style.id)}): named in ${count(stopsNaming(style.id).length, 'stop')}`);
  lines.push('- [Styles by area](#areas)', `- [Style words with no note yet](#uncovered): ${count(uncovered.size, 'word')}`);

  lines.push(
    '',
    '<a id="for-the-reader"></a>',
    '',
    '## For the reader of this list',
    '',
    'StoryWatch is a phone app for self-guided walks about architecture and history in Budapest, in English and Hungarian. Each place is a stop on a walk: something you can stand in front of and look at from the street.',
    '',
    'When the "What to look for" text of a stop, or the text of an area, names an architectural style, the app shows the name in italics with a small i sign. Its note says, in 2 to 4 sentences, what to look for on a building of that style. The same note shows beside many buildings, so it never names one. This list gives every note the app has, where the stops name each style, and style words in the stops that have no note yet. StoryWatch-places.md, if you have it too, lists the places themselves.',
    '',
    '**What is wanted back:** notes for styles that stops name but that have no note yet, mostly from "Style words with no note yet" below. Only styles that the stops of the app name are wanted. For each one, please give:',
    '',
    '- the name of the style in English and in Hungarian;',
    '- the ways the style is written in the texts, in each language. A Hungarian word that takes endings ends in `*`: `barokk*` also finds "barokkos". Never give a short word that also means something else: "román" alone is also "Romanian", so the note has `román kori` and `román stílus*`. The neo- form belongs to the same note;',
    '- "What to look for", in English and in Hungarian, 2 to 4 sentences: when the style was used, then what can be seen from the street (windows, doors, columns, roof, ornament, painting, material), then one sentence on its neo- form if there is one. Never name a building;',
    '- at least one source link that you opened yourself and that supports the text. Wikipedia alone is not enough: please give a source that is not Wikipedia.',
    '',
    'Please also say if a note below looks wrong, or if a way a style is written is missing from its list.',
    '',
    '**How to read the list:**',
    '',
    '- "Draft" means that the owner of the app has not checked the note yet.',
    '- A stop counts for a style when its "What to look for" names the style, in either language.',
    '- "Style words with no note yet" comes from a fixed list of style words, so it may miss some. A style that a stop names only in other words is not in it.',
  );

  lines.push('', '<a id="styles"></a>', '', '## The style notes of the app');
  if (!own.length) lines.push('', '- None yet.');
  for (const style of own) {
    const naming = stopsNaming(style.id);
    lines.push(
      '',
      `<a id="${anchor(style.id)}"></a>`,
      '',
      `### ${style.text.en.title} (${style.text.hu.title})${style.reviewStatus === 'reviewed' ? '' : ', draft'}`,
      '',
      `- ID: \`${style.id}\``,
      `- Written in English as: ${code(style.names.en)}`,
      `- Written in Hungarian as: ${code(style.names.hu)}`,
      '',
      `**What to look for:** ${oneLine(style.text.en.whatToLookFor)}`,
      '',
      `**Mit nézz meg?** ${oneLine(style.text.hu.whatToLookFor)}`,
      '',
      '**Sources:**',
      '',
    );
    for (const source of style.sources) lines.push(`- [${source.title}](${source.url})`);
    lines.push('', `**Named in ${count(naming.length, 'stop')}:** ${naming.length ? naming.map(stopTitle).join('; ') : 'none yet'}`);
  }

  lines.push('', '<a id="areas"></a>', '', '## Styles by area', '');
  lines.push('The styles that the stops of each area name, with how many stops name them. "Area text" says which styles the text on the area itself names.', '');
  lines.push('| Area | Stops | Styles the stops name | Area text |', '|---|---|---|---|');
  for (const area of areas) {
    const ids = area.stops.filter((id) => known.has(id));
    const text = Object.fromEntries(LANGUAGES.map((language) => [language, AREA_TEXTS.map((field) => area.text[language]?.[field] ?? '').join(' ')]));
    const inText = [...new Set(stylesIn(text, matchers).map(({ id }) => id))].map(styleTitle);
    lines.push(`| ${titleOf(area.text)} | ${ids.length} | ${tallyText(tally(ids))} | ${inText.join(', ') || 'none'} |`);
  }
  if (!areas.length) lines.push('| (no area guide) | | | |');
  if (withoutArea.length) {
    lines.push('', `**Stops in no area: ${withoutArea.length}**, by district:`, '');
    lines.push('| District | Stops | Styles the stops name |', '|---|---|---|');
    for (const each of withoutDistricts) {
      const ids = withoutArea.filter(({ id }) => (district.get(id) ?? null) === each).map(({ id }) => id);
      lines.push(`| ${districtName(each)} | ${ids.length} | ${tallyText(tally(ids))} |`);
    }
  }

  lines.push('', '<a id="uncovered"></a>', '', '## Style words with no note yet', '');
  if (!uncovered.size) lines.push('- None found.');
  const words = [...uncovered].sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0]));
  for (const [word, where] of words) {
    lines.push(`### ${word}: ${count(where.size, 'stop')}`, '');
    for (const { stop, sentences } of where.values()) {
      lines.push(`- **${stopTitle(stop)}** (${districtName(district.get(stop.id))})`);
      for (const sentence of sentences) lines.push(`  - ${sentence}`);
    }
    lines.push('');
  }
  if (lines.at(-1) !== '') lines.push('');
  return lines.join('\r\n');
}
