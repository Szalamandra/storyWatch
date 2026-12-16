/**
 * Where sources disagree, a story gives the other value in brackets that start with `or` or `vagy`:
 * "527 m (or 529 m)". The app shows those brackets in italics; the voice reads the text as written.
 */
const OTHER_VALUE = /\((?:or|vagy) [^)]+\)/g;

/** The text cut into parts, each `{ text, uncertain }`, in order. Joined again they give the text. */
export function splitUncertain(text) {
  if (!text) return [];
  const parts = [];
  let from = 0;
  for (const match of text.matchAll(OTHER_VALUE)) {
    if (match.index > from) parts.push({ text: text.slice(from, match.index), uncertain: false });
    parts.push({ text: match[0], uncertain: true });
    from = match.index + match[0].length;
  }
  if (from < text.length) parts.push({ text: text.slice(from), uncertain: false });
  return parts;
}
