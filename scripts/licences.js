// licences.txt: the licences of the software that goes out inside StoryWatch. An APK is a binary
// distribution, so MapLibre (BSD-3) and the others ask for their notices to come with it.
// The Vite build writes it into dist/; the dev server serves it. Settings → About links to it.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const root = join(import.meta.dirname, '..');

/** The Android libraries in the release (Gradle's releaseRuntimeClasspath). All are under Apache 2.0. */
export const ANDROID_LIBRARIES =
  'AndroidX (Google), Kotlin, kotlinx.coroutines and kotlinx.serialization (JetBrains), ' +
  'Guava ListenableFuture (Google), JetBrains Java Annotations, JSpecify';

/** Where Node would find `name` from `from`: its own node_modules, then each folder up. */
function packageFolder(name, from) {
  for (let folder = from; ; folder = dirname(folder)) {
    const candidate = join(folder, 'node_modules', name);
    if (existsSync(join(candidate, 'package.json'))) return candidate;
    if (dirname(folder) === folder) return null;
  }
}

/** Every package that the production dependencies bring, once, without type-only packages. */
export function productionPackages(folder = root) {
  const found = new Map();
  const visit = (name, from) => {
    if (name.startsWith('@types/')) return;
    const at = packageFolder(name, from);
    if (!at) throw new Error(`licences: ${name} is not installed. Run npm install.`);
    if (found.has(at)) return;
    const info = JSON.parse(readFileSync(join(at, 'package.json'), 'utf8'));
    const files = readdirSync(at).filter((file) => /^(licen[cs]e|copying|notice)/i.test(file)).sort();
    found.set(at, {
      name: info.name,
      version: info.version,
      licence: typeof info.license === 'string' ? info.license : info.license?.type ?? 'not given',
      author: typeof info.author === 'string' ? info.author : info.author?.name,
      texts: files.map((file) => readFileSync(join(at, file), 'utf8').trim()),
    });
    for (const dependency of Object.keys(info.dependencies ?? {})) visit(dependency, at);
  };
  const own = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
  for (const dependency of Object.keys(own.dependencies ?? {})) visit(dependency, folder);
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

export function licenceText(folder = root) {
  const line = '='.repeat(72);
  const parts = productionPackages(folder).map(({ name, version, licence, author, texts }) =>
    [
      line,
      `${name} ${version}`,
      `Licence: ${licence}`,
      '',
      texts.length ? texts.join('\n\n') : `The package has no licence file.${author ? ` Author: ${author}.` : ''}`,
    ].join('\n'),
  );
  parts.push(
    [line, ANDROID_LIBRARIES, 'Licence: Apache-2.0', '', readFileSync(join(root, 'scripts/licences/Apache-2.0.txt'), 'utf8').trim()].join('\n'),
  );
  return [
    'StoryWatch: the software inside the app, and its licences',
    '',
    'The map data, the paths, the heights and the Wikipedia texts have their own credits in Settings.',
    '',
    ...parts,
    '',
  ].join('\n');
}

/** Vite plugin: dist/licences.txt in a build, /licences.txt on the dev server. */
export function licencesPlugin() {
  return {
    name: 'storywatch-licences',
    configureServer(server) {
      server.middlewares.use('/licences.txt', (request, response) => {
        response.setHeader('Content-Type', 'text/plain; charset=utf-8');
        response.end(licenceText());
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'licences.txt', source: licenceText() });
    },
  };
}
