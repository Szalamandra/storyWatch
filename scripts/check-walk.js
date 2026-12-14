// Checks walk files with the same code the app uses for import.
//   npm run check-walk content/drafts/my-walk.json
//   npm run check-walk -- --schema     writes docs/walk.schema.json, for whoever drafts walks
import { readFileSync, writeFileSync } from 'node:fs';
import { z } from 'zod';
import { describeProblem } from '../src/formats/describeProblem.js';
import { readWalk, walkFile } from '../src/formats/walk.js';
import { strings } from '../src/i18n/strings.js';

const SCHEMA = new URL('../docs/walk.schema.json', import.meta.url);
const args = process.argv.slice(2);

if (args.includes('--schema')) {
  writeFileSync(SCHEMA, `${JSON.stringify(z.toJSONSchema(walkFile, { io: 'input' }), null, 2)}\n`);
  console.log('Wrote docs/walk.schema.json');
} else if (!args.length) {
  console.error('Which file? For example: npm run check-walk content/drafts/my-walk.json');
  process.exitCode = 1;
}

for (const path of args.filter((arg) => !arg.startsWith('--'))) {
  const { file, problems, warnings } = readWalk(readFileSync(path, 'utf8').replace(/^﻿/, ''));
  console.log(file ? `OK: ${path}, ${file.walk.stops.length} stops` : `NOT VALID: ${path}`);
  for (const problem of problems) console.log(`  - ${describeProblem(problem, strings.en)}`);
  for (const warning of warnings) console.log(`  ? ${describeProblem(warning, strings.en)}`);
  if (!file) process.exitCode = 1;
}
