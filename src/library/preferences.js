// The three preferences a backup carries.
import { loadStoryLanguage, saveStoryLanguage } from '../i18n/story.js';
import { loadLanguage, saveLanguage } from '../i18n/strings.js';
import { loadPreference, savePreference } from '../theme/appearance.js';

export const loadPreferences = () => ({
  appearance: loadPreference(localStorage), // `system` stays `system`
  uiLanguage: loadLanguage(localStorage, navigator.language),
  storyLanguage: loadStoryLanguage(localStorage),
});

export function savePreferences({ appearance, uiLanguage, storyLanguage }) {
  savePreference(localStorage, appearance);
  saveLanguage(localStorage, uiLanguage);
  saveStoryLanguage(localStorage, storyLanguage);
}
