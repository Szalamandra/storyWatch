import { androidFiles } from './android.js';

/**
 * Lets the person save a text file: Android's "Save as", or a download in a desktop browser.
 * Returns true only if the file is known to be saved.
 */
export async function saveFile(name, text) {
  if (androidFiles) return (await androidFiles.saveAs({ name, text })).saved;
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return false;
}
