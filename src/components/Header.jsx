import { useEffect, useRef, useState } from 'react';
import logo from '../assets/logo.webp';
import { LANGUAGES } from '../i18n/strings.js';
import { LanguageIcon, SearchIcon, SettingsIcon } from './icons.jsx';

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
      <LanguageMenu text={text} language={language} onLanguage={onLanguage} />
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

/**
 * A globe that opens the two languages. The menu is a non-modal `<dialog>`, so Back closes it
 * like any open window (App.jsx). A tap outside it or Escape closes it too.
 */
function LanguageMenu({ text, language, onLanguage }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const toggleRef = useRef(null);
  const chosenRef = useRef(null);
  const names = text.appLanguageChoice;

  useEffect(() => {
    if (!open) return undefined;
    chosenRef.current?.focus();
    const onPointerDown = (event) => {
      if (!wrapRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const close = () => {
    setOpen(false);
    toggleRef.current.focus();
  };

  return (
    <div className="language" ref={wrapRef}>
      <button
        ref={toggleRef}
        type="button"
        className="icon-button"
        aria-label={`${text.language}: ${names[language]}`}
        aria-expanded={open}
        aria-controls={open ? 'language-menu' : undefined}
        onClick={() => setOpen(!open)}
      >
        <LanguageIcon />
      </button>
      {open && (
        <dialog
          open
          id="language-menu"
          className="language-menu"
          aria-label={text.language}
          onClose={() => setOpen(false)}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return;
            // Only the menu closes, not the panel below it.
            event.stopPropagation();
            close();
          }}
        >
          {LANGUAGES.map((code) => (
            <button
              key={code}
              ref={code === language ? chosenRef : undefined}
              type="button"
              lang={code}
              aria-pressed={code === language}
              onClick={() => {
                onLanguage(code);
                close();
              }}
            >
              <span className="language-tick" aria-hidden="true">
                {code === language ? '✓' : ''}
              </span>
              {names[code]}
            </button>
          ))}
        </dialog>
      )}
    </div>
  );
}
