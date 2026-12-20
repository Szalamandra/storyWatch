/**
 * Two kinds of brackets mark what a draft is not sure of:
 * - where sources disagree, the other value, in brackets that start with `or` or `vagy`: "527 m (or 529 m)";
 * - a fact that only one source gives is followed by "(to be checked)" or "(ellenőrizendő)":
 *   "It was built in 1924 (to be checked)."
 * The app shows neither bracket. A small ! sign after the fact stands for it, and its note says the
 * issue: only one source, or the other source's value. The voice reads the other value, with its
 * `or` / `vagy`, and leaves out the check mark.
 */
const MARKED = /\((?:(?:or|vagy) [^)]+|to be checked|ellenőrizendő)\)/g;
const CHECK = /^\((?:to be checked|ellenőrizendő)\)$/;
const CHECKS = /\s*\((?:to be checked|ellenőrizendő)\)/g;
const PUNCTUATION = /^[.,;:!?]+/;
const SEVERAL = /, (?:or|vagy) /;

/**
 * The text cut into pieces for showing, in order. A plain piece is `{ text, sign: null }`. A fact with a
 * ! sign after it is `{ text, sign, after }`, with `sign` `'check'` or `'other'`, and `after` the
 * punctuation right after its bracket, which stays with the sign so that an open note never comes
 * before it. Where sources disagree, the piece also has `other`, the other value without its `or`, and
 * `several` when the bracket holds more than one other value.
 */
export function storyPieces(text) {
  if (!text) return [];
  const pieces = [];
  let from = 0;
  for (const match of text.matchAll(MARKED)) {
    const before = text.slice(from, match.index);
    from = match.index + match[0].length;
    const fact = before.trimEnd();
    // A bracket with no words before it has nothing to stand by. A check mark right after a disagreement
    // adds nothing to the sign the disagreement has.
    if (!fact) continue;
    const after = text.slice(from).match(PUNCTUATION)?.[0] ?? '';
    from += after.length;
    if (CHECK.test(match[0])) {
      pieces.push({ text: fact, sign: 'check', after });
    } else {
      const other = match[0].slice(1, -1).replace(/^(?:or|vagy) /, '');
      pieces.push({ text: fact, sign: 'other', other, several: SEVERAL.test(match[0]), after });
    }
  }
  if (from < text.length) pieces.push({ text: text.slice(from), sign: null });
  return pieces;
}

/** The text without the check marks, as it is read aloud. The other values of disagreements stay. */
export function withoutChecks(text) {
  return text ? text.replace(CHECKS, '') : text;
}

/** The text without either bracket, as it is shown. */
export function withoutMarks(text) {
  return text ? text.replace(/\s*\((?:(?:or|vagy) [^)]+|to be checked|ellenőrizendő)\)/g, '') : text;
}

/**
 * The text as parts to show, in order:
 * - `{ kind: 'text', text }`;
 * - `{ kind: 'style', text, style }`, the first mention of a style, found by `find(text)`, which
 *   returns `[{ start, end, style }]` (`findStyles()` of `src/library/styles.js`);
 * - `{ kind: 'sign', word, sign, after, … }`, the last word of a fact that has a ! sign, with the rest
 *   of its piece from `storyPieces()`.
 * Joined again they give `withoutMarks(text)`. `seen` holds the styles already marked, so a passage cut into
 * sentences marks each style only at its first mention.
 */
export function storyParts(text, find = null, seen = new Set()) {
  const parts = [];
  const addText = (segment) => {
    let from = 0;
    for (const { start, end, style } of find ? find(segment) : []) {
      if (seen.has(style.id)) continue;
      seen.add(style.id);
      if (start > from) parts.push({ kind: 'text', text: segment.slice(from, start) });
      parts.push({ kind: 'style', text: segment.slice(start, end), style });
      from = end;
    }
    if (from < segment.length) parts.push({ kind: 'text', text: segment.slice(from) });
  };
  for (const piece of storyPieces(text)) {
    if (!piece.sign) {
      addText(piece.text);
      continue;
    }
    const { text: fact, ...sign } = piece;
    const [head, word] = lastWord(fact);
    addText(head);
    parts.push({ kind: 'sign', ...sign, word });
  }
  return parts;
}

/** The text cut before its last word, so a sign can stay on the same line as that word. */
export function lastWord(text) {
  const cut = text.lastIndexOf(' ') + 1;
  return [text.slice(0, cut), text.slice(cut)];
}
