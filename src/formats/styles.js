// The style guide: a short note on each architectural style that stops name, with what to look for
// on a building of that style. Written in content/styles.json, built by `npm run build-catalogue`.
import { z } from 'zod';
import { check, failed, itemId, noRepeatedIds, readJson, sources, storyText, unknownFields } from './walk.js';

export const STYLES_FORMAT = 'storywatch.styles';
export const STYLES_VERSION = 1;
const STYLE_TEXTS = ['title', 'whatToLookFor'];

/**
 * A name of the style as it is written in a stop, matched as whole words regardless of capitals.
 * A name ending in `*` may go on with letters, for Hungarian endings: `barokk*` finds "barokkos".
 */
const name = z.string().trim().min(2).max(60).regex(/^[^*]+\*?$/, { error: 'badStyleName' });
const names = z.array(name).min(1).max(20);
const styleText = z.object(Object.fromEntries(STYLE_TEXTS.map((field) => [field, storyText(field)])));

const style = z.object({
  id: itemId,
  reviewStatus: z.enum(['draft', 'reviewed']),
  names: z.object({ en: names, hu: names }),
  text: z.object({ en: styleText, hu: styleText }),
  sources: sources(STYLE_TEXTS).min(1),
});

export const stylesFile = z.object({
  format: z.literal(STYLES_FORMAT),
  schemaVersion: z.literal(STYLES_VERSION),
  styles: z.array(style).min(1).max(100).superRefine(noRepeatedIds),
});

/** Reads a style guide. Returns { file, problems, warnings }, like readWalk(). */
export function readStyles(text) {
  const { data, problem } = readJson(text.replace(/^﻿/, ''));
  if (problem) return failed(problem);
  if (data?.format !== STYLES_FORMAT) return failed('notStyles');
  if (data.schemaVersion > STYLES_VERSION) return failed('newerVersion');

  const { value, problems } = check(stylesFile, data);
  if (!value) return { file: null, problems, warnings: [] };
  return { file: value, problems: [], warnings: [...unknownFields(data, value), ...namesUsedTwice(value.styles)] };
}

/** A name that two styles give would always find the first one only. */
function namesUsedTwice(styles) {
  const owner = new Map();
  const warnings = [];
  styles.forEach((style, index) => {
    for (const language of ['en', 'hu']) {
      style.names[language].forEach((written, at) => {
        const key = `${language}:${written.toLocaleLowerCase(language)}`;
        if (owner.has(key) && owner.get(key) !== style.id) {
          warnings.push({ path: ['styles', index, 'names', language, at], code: 'sameStyleName' });
        }
        owner.set(key, style.id);
      });
    }
  });
  return warnings;
}
