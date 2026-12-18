// The style guide that comes with the app: public/catalogue/styles.json, made by `npm run build-catalogue`
// from content/styles.json. A style named in "What to look for" gets a note on what to look for in it.
import { useEffect, useState } from 'react';
import { readStyles } from '../formats/styles.js';

let loading = null;

/** The styles of the app: [] when the guide cannot be read. Read once. */
export function loadStyles() {
  loading ??= fetch(`${import.meta.env.BASE_URL}catalogue/styles.json`)
    .then((reply) => {
      if (!reply.ok) throw new Error(`catalogue/styles.json: ${reply.status}`);
      return reply.text();
    })
    .then((text) => readStyles(text).file?.styles ?? [])
    .catch((error) => {
      console.warn('The style guide cannot be read.', error);
      loading = null; // the next stop tries again
      return [];
    });
  return loading;
}

/** The styles, or null until they are read. */
export function useStyles() {
  const [styles, setStyles] = useState(null);
  useEffect(() => {
    let current = true;
    loadStyles().then((list) => current && setStyles(list));
    return () => {
      current = false;
    };
  }, []);
  return styles;
}

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const bare = (name) => name.replace(/\*$/, '');

/**
 * One search for the names of the styles in one language, or null when there are none. A name matches
 * whole words, regardless of capitals; one ending in `*` may go on with letters, for Hungarian endings.
 * A name never starts inside a word or after a hyphen, and longer names are tried first, so
 * "neo-baroque" is found as itself, never as "baroque".
 */
export function styleMatcher(styles, language) {
  const names = (styles ?? [])
    .flatMap((style) => (style.names[language] ?? []).map((name) => ({ name, style })))
    .sort((a, b) => bare(b.name).length - bare(a.name).length);
  if (!names.length) return null;
  const groups = names.map(({ name }) => `(${escape(bare(name))}${name.endsWith('*') ? '\\p{L}*' : ''})`);
  return { regex: new RegExp(`(?<![\\p{L}\\p{N}-])(?:${groups.join('|')})(?![\\p{L}\\p{N}])`, 'giu'), names };
}

/** Every style named in a text, in order: { start, end, style }. */
export function findStyles(text, matcher) {
  if (!matcher || !text) return [];
  return [...text.matchAll(matcher.regex)].map((match) => {
    const group = match.slice(1).findIndex((value) => value !== undefined);
    return { start: match.index, end: match.index + match[0].length, style: matcher.names[group].style };
  });
}
