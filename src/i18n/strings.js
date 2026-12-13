export const LANGUAGES = ['en', 'hu'];
export const LANGUAGE_KEY = 'storywatch.uiLanguage';

export const strings = {
  en: {
    language: 'Language',
    settings: 'Settings',
    appearance: 'Appearance',
    dark: 'Dark',
    light: 'Light',
    system: 'System',
    systemHint: 'Follows your device setting',
    close: 'Close',
    map: 'Map of the walk',
    demoNotice: 'Demo, not for navigation',
    schematicNotice: 'Schematic map, not for navigation',
    retry: 'Load street map',
    mapUnavailable: 'The map cannot be shown on this device. You can still open each stop here.',
    distance: 'Distance',
    walking: 'Walking',
    atStops: 'At stops',
    stops: 'Stops',
    minutes: 'min',
    aboutWalk: 'About this walk',
    startWalk: 'Start walk',
    endWalk: 'End walk',
    stopOf: (n, total) => `Stop ${n} of ${total}`,
    stop: (n) => `Stop ${n}`,
    previous: 'Previous',
    next: 'Next',
    readStop: 'Read about this stop',
    whatToLookFor: 'What to look for',
    whyItMatters: 'Why it matters',
    connection: 'What connects the route',
    styles: 'Styles and details',
    people: 'People and changes',
    sources: 'Sources',
    category: {
      residential: 'Residential building',
      church: 'Church',
      public: 'Public building',
      square: 'Square or park',
      monument: 'Monument',
    },
  },
  hu: {
    language: 'Nyelv',
    settings: 'Beállítások',
    appearance: 'Megjelenés',
    dark: 'Sötét',
    light: 'Világos',
    system: 'Rendszer',
    systemHint: 'Az eszköz beállítását követi',
    close: 'Bezárás',
    map: 'A séta térképe',
    demoNotice: 'Bemutató, nem navigációhoz',
    schematicNotice: 'Vázlatos térkép, nem navigációhoz',
    retry: 'Utcatérkép betöltése',
    mapUnavailable: 'A térkép ezen az eszközön nem jeleníthető meg. A megállókat innen is megnyithatod.',
    distance: 'Távolság',
    walking: 'Gyaloglás',
    atStops: 'Megállóknál',
    stops: 'Megállók',
    minutes: 'perc',
    aboutWalk: 'A séta története',
    startWalk: 'Séta indítása',
    endWalk: 'Séta befejezése',
    stopOf: (n, total) => `${n}. megálló, összesen ${total}`,
    stop: (n) => `${n}. megálló`,
    previous: 'Előző',
    next: 'Következő',
    readStop: 'A megálló története',
    whatToLookFor: 'Mit nézz meg?',
    whyItMatters: 'Miért fontos?',
    connection: 'Mi köti össze az útvonalat',
    styles: 'Stílusok és részletek',
    people: 'Emberek és változások',
    sources: 'Források',
    category: {
      residential: 'Lakóépület',
      church: 'Templom',
      public: 'Középület',
      square: 'Tér vagy park',
      monument: 'Emlékmű',
    },
  },
};

export function loadLanguage(storage, deviceLanguage) {
  try {
    const saved = storage.getItem(LANGUAGE_KEY);
    if (LANGUAGES.includes(saved)) return saved;
  } catch {
    // Fall through to the device language.
  }
  return /^hu\b/i.test(deviceLanguage ?? '') ? 'hu' : 'en';
}

export function saveLanguage(storage, language) {
  try {
    storage.setItem(LANGUAGE_KEY, language);
  } catch {
    // Storage can be blocked. The choice still applies until the app closes.
  }
}
