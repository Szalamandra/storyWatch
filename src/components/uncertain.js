/**
 * Two kinds of brackets mark what a draft is not sure of:
 * - where sources disagree, the other value, in brackets that start with `or` or `vagy`: "527 m (or 529 m)";
 * - a fact that only one source gives, or that no source confirms well, is followed by
 *   "(to be checked)" or "(ellenőrizendő)": "It was built in 1924 (to be checked)."
 * The app shows both in italics; the voice reads the text as written.
 */
const OTHER_VALUE = /\((?:(?:or|vagy) [^)]+|to be checked|ellenőrizendő)\)/g;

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
