// The area guide: a short text on each neighbourhood that stops of the app are in, with its history, its typical
// architecture and something to look out for. Written in content/areas.json, built by `npm run build-catalogue`.
import { z } from 'zod';
import { check, failed, itemId, noRepeatedIds, readJson, sources, storyText, unknownFields } from './walk.js';

export const AREAS_FORMAT = 'storywatch.areas';
export const AREAS_VERSION = 1;
const LONGEST = 600; // characters of one text: a walk may show three areas, read on a phone in the street

const passage = z.string().trim().min(1).max(LONGEST);
const areaTexts = z.object({
  title: storyText('title'),
  history: passage,
  architecture: passage,
  lookOutFor: passage.optional(), // only when a source supports it
});

const area = z
  .object({
    id: itemId,
    reviewStatus: z.enum(['draft', 'reviewed']),
    stops: z.array(itemId).min(1).max(200),
    text: z.object({ en: areaTexts, hu: areaTexts }),
    sources: sources(['history', 'architecture', 'lookOutFor']).min(1),
  })
  .superRefine(({ text }, context) => {
    const missing = ['en', 'hu'].filter((language) => text[language].lookOutFor === undefined);
    if (missing.length === 1) context.addIssue({ code: 'custom', message: 'missing', path: ['text', missing[0], 'lookOutFor'] });
  });

export const areasFile = z.object({
  format: z.literal(AREAS_FORMAT),
  schemaVersion: z.literal(AREAS_VERSION),
  areas: z.array(area).min(1).max(100).superRefine(noRepeatedIds).superRefine(noStopTwice),
});

/** Reads an area guide. Returns { file, problems, warnings }, like readWalk(). */
export function readAreas(text) {
  const { data, problem } = readJson(text.replace(/^﻿/, ''));
  if (problem) return failed(problem);
  if (data?.format !== AREAS_FORMAT) return failed('notAreas');
  if (data.schemaVersion > AREAS_VERSION) return failed('newerVersion');

  const { value, problems } = check(areasFile, data);
  if (!value) return { file: null, problems, warnings: [] };
  return { file: value, problems: [], warnings: unknownFields(data, value) };
}

/** A stop is in one area only, or its walk would count it twice. */
function noStopTwice(areas, context) {
  const seen = new Set();
  areas.forEach(({ stops }, index) => {
    stops.forEach((id, at) => {
      if (seen.has(id)) context.addIssue({ code: 'custom', message: 'stopInTwoAreas', path: [index, 'stops', at] });
      seen.add(id);
    });
  });
}
