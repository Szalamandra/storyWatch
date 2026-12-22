// The preferences a backup carries.
import { loadLanguage, saveLanguage } from '../i18n/strings.js';
import { loadPreference, savePreference } from '../theme/appearance.js';

// The stories follow the language of the app: there is no setting of their own any more. Backups still carry
// the field, because older apps need it and older backups have it; it is always written as `same-as-ui` and
// ignored when a backup is restored.
const STORY_LANGUAGE = 'same-as-ui';

export const loadPreferences = () => ({
  appearance: loadPreference(localStorage), // `system` stays `system`
  uiLanguage: loadLanguage(localStorage, navigator.language),
  storyLanguage: STORY_LANGUAGE,
});

export function savePreferences({ appearance, uiLanguage }) {
  savePreference(localStorage, appearance);
  saveLanguage(localStorage, uiLanguage);
}
