// A second copy of the library in a private file of the Android app, in case the WebView loses its
// database. It goes when the app is uninstalled, so it does not replace a backup.
import { readBackup, writeBackup } from '../formats/backup.js';
import { androidFiles } from '../platform/android.js';
import { loadPreferences } from './preferences.js';

/** Nobody needs to wait for this. A failure only costs the second copy, so it is not shown either. */
export async function updateSafetyCopy(data) {
  try {
    await androidFiles?.writeSafetyCopy({ text: writeBackup(data, loadPreferences()) });
  } catch (error) {
    console.warn('The safety copy could not be written.', error);
  }
}

/** The copy as a checked backup if it holds any walks, otherwise null. */
export async function findSafetyCopy() {
  try {
    const { text } = (await androidFiles?.readSafetyCopy()) ?? {};
    const { file } = text ? readBackup(text) : {};
    return file?.library.walks.length ? file : null;
  } catch (error) {
    console.warn('The safety copy could not be read.', error);
    return null;
  }
}
