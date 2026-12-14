const LONGEST = 3500; // Android refuses more than 4000 characters at once.

/** Splits a text for reading aloud. Short pieces also let reading stop quickly. */
export function splitSentences(text, language) {
  const pieces = [...new Intl.Segmenter(language, { granularity: 'sentence' }).segment(text)];
  return pieces.map(({ segment }) => segment.trim()).filter(Boolean).flatMap(shorten);
}

function shorten(sentence) {
  if (sentence.length <= LONGEST) return [sentence];
  const space = sentence.lastIndexOf(' ', LONGEST);
  const end = space > 0 ? space : LONGEST;
  return [sentence.slice(0, end), ...shorten(sentence.slice(end).trim())];
}
