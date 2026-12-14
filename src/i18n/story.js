// The language of the stories, which can differ from the language of the buttons.
import { LANGUAGES } from './strings.js';

export const STORY_LANGUAGE_KEY = 'storywatch.storyLanguage';
export const STORY_LANGUAGES = ['same-as-ui', ...LANGUAGES];

export function loadStoryLanguage(storage) {
  try {
    const saved = storage.getItem(STORY_LANGUAGE_KEY);
    return STORY_LANGUAGES.includes(saved) ? saved : 'same-as-ui';
  } catch {
    return 'same-as-ui';
  }
}

export function saveStoryLanguage(storage, choice) {
  try {
    storage.setItem(STORY_LANGUAGE_KEY, choice);
  } catch {
    // Storage can be blocked. The choice still applies until the app closes.
  }
}

/**
 * The text in the wanted language, or in the other one if that is missing.
 * Returns { text, language }, where language is the one the text is really in.
 */
export function pickText(texts, wanted) {
  const language = texts[wanted] === undefined ? LANGUAGES.find((code) => texts[code] !== undefined) : wanted;
  return { text: texts[language], language };
}
