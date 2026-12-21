// Checks walk files and stops files with the same code the app uses for import, the style guide and the area guide.
//   npm run check-walk content/drafts/my-walk.json
//   npm run check-walk content/styles.json
//   npm run check-walk content/areas.json
//   npm run check-walk -- --schema     writes docs/walk.schema.json and docs/stops.schema.json
import { readFileSync, writeFileSync } from 'node:fs';
import { z } from 'zod';
import { AREAS_FORMAT, readAreas } from '../src/formats/areas.js';
import { describeProblem } from '../src/formats/describeProblem.js';
import { readStyles, STYLES_FORMAT } from '../src/formats/styles.js';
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

const read = async (text) => {
  if (text.includes(`"${STYLES_FORMAT}"`)) return readStyles(text);
  if (text.includes(`"${AREAS_FORMAT}"`)) return readAreas(text);
  return readContent(text);
};
const countOf = (file) => {
  if (file.styles) return `${file.styles.length} styles`;
  if (file.areas) return `${file.areas.length} areas`;
  return `${(file.walk ?? file).stops.length} stops`;
};

for (const path of args.filter((arg) => !arg.startsWith('--'))) {
  const text = readFileSync(path, 'utf8');
  const { file, problems, warnings } = await read(text);
  console.log(file ? `OK: ${path}, ${countOf(file)}` : `NOT VALID: ${path}`);
  for (const problem of problems) console.log(`  - ${describeProblem(problem, strings.en)}`);
  for (const warning of warnings) console.log(`  ? ${describeProblem(warning, strings.en)}`);
  if (!file) process.exitCode = 1;
}
