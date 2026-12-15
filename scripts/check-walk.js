// Checks walk files and stops files with the same code the app uses for import.
//   npm run check-walk content/drafts/my-walk.json
//   npm run check-walk -- --schema     writes docs/walk.schema.json and docs/stops.schema.json
import { readFileSync, writeFileSync } from 'node:fs';
import { z } from 'zod';
import { describeProblem } from '../src/formats/describeProblem.js';
import { placeAddresses } from '../src/formats/placeAddresses.js';
import { readStops, readWalk, stopsFile, walkFile } from '../src/formats/walk.js';
import { strings } from '../src/i18n/strings.js';

const args = process.argv.slice(2);
const readAddressFile = (name) => JSON.parse(readFileSync(new URL(`../public/addresses/${name}.json`, import.meta.url), 'utf8'));

if (args.includes('--schema')) {
  for (const [name, schema] of Object.entries({ walk: walkFile, stops: stopsFile })) {
    const path = `docs/${name}.schema.json`;
    writeFileSync(new URL(`../${path}`, import.meta.url), `${JSON.stringify(z.toJSONSchema(schema, { io: 'input' }), null, 2)}\n`);
    console.log(`Wrote ${path}`);
  }
} else if (!args.length) {
  console.error('Which file? For example: npm run check-walk content/drafts/my-walk.json');
  process.exitCode = 1;
}

for (const path of args.filter((arg) => !arg.startsWith('--'))) {
  const text = readFileSync(path, 'utf8').replace(/^﻿/, '');
  let { file, problems, warnings } = readWalk(text);
  if (problems[0]?.code === 'isStops') ({ file, problems, warnings } = readStops(text));
  ({ file, problems, warnings } = await placeAddresses({ file, problems, warnings }, readAddressFile));
  console.log(file ? `OK: ${path}, ${(file.walk ?? file).stops.length} stops` : `NOT VALID: ${path}`);
  for (const problem of problems) console.log(`  - ${describeProblem(problem, strings.en)}`);
  for (const warning of warnings) console.log(`  ? ${describeProblem(warning, strings.en)}`);
  if (!file) process.exitCode = 1;
}
