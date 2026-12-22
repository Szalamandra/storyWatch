// The stories are shown in the language of the app. A story missing in it shows in the other language.
import { LANGUAGES } from './strings.js';

// What a backup may say about the language of the stories. The app has no such setting any more, but older
// backups carry it and older apps need it.
export const STORY_LANGUAGES = ['same-as-ui', ...LANGUAGES];

/**
 * The text in the wanted language, or in the other one if that is missing.
 * Returns { text, language }, where language is the one the text is really in.
 */
export function pickText(texts, wanted) {
  const language = texts[wanted] === undefined ? LANGUAGES.find((code) => texts[code] !== undefined) : wanted;
  return { text: texts[language], language };
}
