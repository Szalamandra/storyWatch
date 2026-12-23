// Puts the web page together in dist-site/: site/ with the app's colours, logo and icon, so the colours
// stay only in src/theme/tokens.css. GitHub Pages publishes dist-site/ (.github/workflows/pages.yml).
//   node scripts/site.js
import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readPackage } from './appInfo.js';

const root = join(import.meta.dirname, '..');

export function buildSite(target = join(root, 'dist-site')) {
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  cpSync(join(root, 'site'), target, { recursive: true });
  copyFileSync(join(root, 'src/theme/tokens.css'), join(target, 'tokens.css'));
  copyFileSync(join(root, 'src/assets/logo.webp'), join(target, 'logo.webp'));
  copyFileSync(join(root, 'public/favicon.png'), join(target, 'favicon.png'));
  // The version of package.json, so the page names the release it links to.
  const page = join(target, 'index.html');
  writeFileSync(page, readFileSync(page, 'utf8').replaceAll('{{version}}', readPackage().version));
  return target;
}

if (import.meta.main) console.log(`The web page is in ${buildSite()}`);
