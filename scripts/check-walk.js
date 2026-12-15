// Checks walk files and stops files with the same code the app uses for import.
//   npm run check-walk content/drafts/my-walk.json
//   npm run check-walk -- --schema     writes docs/walk.schema.json and docs/stops.schema.json
import { readFileSync, writeFileSync } from 'node:fs';
import { z } from 'zod';
import { describeProblem } from '../src/formats/describeProblem.js';
import { stopsFile, walkFile } from '../src/formats/walk.js';
import { strings } from '../src/i18n/strings.js';
import { readContent } from './readContent.js';

const args = process.argv.slice(2);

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
  const { file, problems, warnings } = await readContent(readFileSync(path, 'utf8'));
  console.log(file ? `OK: ${path}, ${(file.walk ?? file).stops.length} stops` : `NOT VALID: ${path}`);
  for (const problem of problems) console.log(`  - ${describeProblem(problem, strings.en)}`);
  for (const warning of warnings) console.log(`  ? ${describeProblem(warning, strings.en)}`);
  if (!file) process.exitCode = 1;
}
