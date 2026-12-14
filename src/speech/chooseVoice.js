const REGIONS = { en: ['en-GB', 'en-US'], hu: ['hu-HU'] };

/**
 * The voice for a text in `language`, or null. Never one for another language: an English voice
 * reading Hungarian cannot be understood.
 *
 * A voice on the device comes first. It works without internet, and the text stays on the device.
 */
export function chooseVoice(voices, language) {
  const matching = voices.filter((voice) => voice.language.toLowerCase().split(/[-_]/)[0] === language);
  const onDevice = matching.filter((voice) => voice.offline && voice.installed);
  const online = matching.filter((voice) => !voice.offline);
  const regions = REGIONS[language];
  const rank = ({ language: tag }) => (regions.includes(tag) ? regions.indexOf(tag) : regions.length);
  const best = (list) => list.toSorted((a, b) => rank(a) - rank(b) || b.quality - a.quality)[0];
  return best(onDevice) ?? best(online) ?? null;
}
