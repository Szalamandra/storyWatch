// Reads a walk file or a stops file in Node with the same code as the import of the app, addresses
// included. Used by check-walk.js and build-catalogue.js. Unlike the import, it places a stop whose house is not
// known in the middle of its street: the list of places marks that as a guess.
import { readFileSync } from 'node:fs';
import { placeAddresses } from '../src/formats/placeAddresses.js';
import { readStops, readWalk } from '../src/formats/walk.js';

export const readAddressFile = (name) =>
  JSON.parse(readFileSync(new URL(`../public/addresses/${name}.json`, import.meta.url), 'utf8'));

/** { file, problems, warnings, guesses } as in the app. A file that is not a walk is read as stops. */
export async function readContent(text, readAddresses = readAddressFile) {
  const plain = text.replace(/^﻿/, '');
  let result = readWalk(plain);
  if (result.problems[0]?.code === 'isStops') result = readStops(plain);
  return placeAddresses(result, readAddresses, { guessStreets: true });
}
