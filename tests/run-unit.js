// VS Code can open this folder as "d:\" while Vitest resolves it as "D:\". Node then treats
// them as two folders, loads Vitest twice, and no test runs. Start Vitest from the real path.
import { realpathSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = realpathSync.native(process.cwd());
process.chdir(root);
process.argv.splice(2, 0, 'run');
await import(pathToFileURL(join(root, 'node_modules/vitest/vitest.mjs')));
