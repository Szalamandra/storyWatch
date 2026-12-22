// How long the person spends at each stop, for the times of walks and the planner's budget. Kept on this
// device like the theme; backups do not carry it. It changes only the shown copies of the stops: the stops'
// own `visitMinutes` in files and in the library stay as they are, and `own` uses them.
import { withoutChecks } from '../components/uncertain.js';
import { pickText } from '../i18n/story.js';
import { strings } from '../i18n/strings.js';

export const STOP_TIME_KEY = 'storywatch.stopTime';
export const STOP_TIME_KINDS = ['own', 'none', 'reading', 'minutes'];
export const TIMER = { min: 1, max: 20, start: 5 };

const DEFAULT = { kind: 'own', minutes: TIMER.start };

// Words a minute of the voice at its usual speed. Hungarian words are longer, so fewer go in a minute.
const WORDS_PER_MINUTE = { en: 150, hu: 110 };

const fitMinutes = (minutes) =>
  Number.isInteger(minutes) ? Math.min(TIMER.max, Math.max(TIMER.min, minutes)) : TIMER.start;

/** { kind, minutes }. Anything stored that is not valid counts as the default. */
export function loadStopTime(storage) {
  try {
    const stored = JSON.parse(storage.getItem(STOP_TIME_KEY));
    if (!STOP_TIME_KINDS.includes(stored?.kind)) return { ...DEFAULT };
    return { kind: stored.kind, minutes: fitMinutes(stored.minutes) };
  } catch {
    return { ...DEFAULT };
  }
}

export function saveStopTime(storage, { kind, minutes }) {
  try {
    storage.setItem(STOP_TIME_KEY, JSON.stringify({ kind, minutes }));
  } catch {
    // Storage can be blocked. The choice still applies until the app closes.
  }
}

/** About how many minutes the voice takes to read the stop's card in the story language, at least 1. */
export function readingMinutes(stop, storyLanguage) {
  const { text, language } = pickText(stop.story, storyLanguage);
  const spoken = strings[language];
  const read = [text.title, spoken.whatToLookFor, text.whatToLookFor, spoken.whyItMatters, text.whyItMatters]
    .map(withoutChecks)
    .join(' ');
  const words = read.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / (WORDS_PER_MINUTE[language] ?? WORDS_PER_MINUTE.en)));
}

/** stop → its minutes, by the choice. */
export function stopTimer({ kind, minutes }, storyLanguage) {
  if (kind === 'none') return () => 0;
  if (kind === 'minutes') return () => minutes;
  if (kind === 'reading') return (stop) => readingMinutes(stop, storyLanguage);
  return (stop) => stop.visitMinutes;
}

/** Copies of the stops with the chosen minutes. */
export const withStopTime = (stops, timer) => stops.map((stop) => ({ ...stop, visitMinutes: timer(stop) }));
