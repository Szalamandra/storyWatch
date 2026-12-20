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

const opened = (text) => (text.match(/\(/g)?.length ?? 0) - (text.match(/\)/g)?.length ?? 0);

/**
 * A story cut into its sentences as shown, so a tap on one can start the voice there. The marks and the
 * spaces stay, so the pieces joined give the text again. A sentence goes on while a bracket is open, as
 * in "(vagy id. Ray Rezső)", where an abbreviation could look like its end.
 */
export function storySentences(text, language) {
  if (!text) return [];
  const sentences = [];
  let open = 0;
  for (const { segment } of new Intl.Segmenter(language, { granularity: 'sentence' }).segment(text)) {
    if (open > 0 || (sentences.length && !segment.trim())) sentences[sentences.length - 1] += segment;
    else sentences.push(segment);
    open = Math.max(0, opened(sentences.at(-1)));
  }
  return sentences;
}
