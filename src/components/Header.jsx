import logo from '../assets/logo.webp';
import { LANGUAGES } from '../i18n/strings.js';
import { SearchIcon, SettingsIcon } from './icons.jsx';

const LANGUAGE_NAMES = { en: 'English', hu: 'Magyar' };

/** `onPlaces` is null while a step is under way that the Places screen would break. */
export default function Header({ text, language, onLanguage, onPlaces, onSettings }) {
  return (
    <header className="header">
      <h1 className="brand">
        <span className="logo">
          <img src={logo} alt="" />
        </span>
        StoryWatch
      </h1>
      <div className="language" role="group" aria-label={text.language}>
        {LANGUAGES.map((code) => (
          <button
            key={code}
            type="button"
            lang={code}
            aria-label={`${code.toUpperCase()}, ${LANGUAGE_NAMES[code]}`}
            aria-pressed={code === language}
            onClick={() => onLanguage(code)}
          >
            {code.toUpperCase()}
          </button>
        ))}
      </div>
      {onPlaces && (
        <button type="button" className="icon-button" aria-label={text.findPlace} onClick={onPlaces}>
          <SearchIcon />
        </button>
      )}
      <button type="button" className="icon-button" aria-label={text.settings} onClick={onSettings}>
        <SettingsIcon />
      </button>
    </header>
  );
}
