const PICTOGRAMS = {
  residential: 'M4 20V9l8-6 8 6v11h-6v-6h-4v6z',
  church: 'M11 2h2v2h2v2h-2v3l6 5v7h-5v-4a2 2 0 0 0-4 0v4H5v-7l6-5V6H9V4h2z',
  public: 'M12 3 3 8v2h18V8zM5 11v7h3v-7zm5.5 0v7h3v-7zM16 11v7h3v-7zM3 19v2h18v-2z',
  // A fountain on paving
  square:
    'M12 2c-1 1.5-1.5 2.6-1.5 3.5a1.5 1.5 0 0 0 3 0c0-.9-.5-2-1.5-3.5zM6 8.5h12a6 3.4 0 0 1-12 0zM11 11.5h2v4.5h-2zM3 16h18v2.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5zM2 21h20v1H2z',
  // A tree
  park: 'M12 2a6 6 0 0 0-5.6 8A5 5 0 0 0 8 19h3v3h2v-3h3a5 5 0 0 0 1.6-9A6 6 0 0 0 12 2z',
  monument: 'M12 2 9.5 5v11h5V5zM7 17v2h10v-2zM5 20v2h14v-2z',
};

export function Pictogram({ category }) {
  return (
    <svg className="pictogram" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PICTOGRAMS[category]} />
    </svg>
  );
}

export function ListenIcon() {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" />
    </svg>
  );
}

/** For the time at each stop: the stop's own time, none, and a timer. Reading time uses ListenIcon. */
export function StopTimeIcon() {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 21s-6-5.4-6-10.5a6 6 0 0 1 12 0C18 15.6 12 21 12 21z" />
      <circle cx="12" cy="10.5" r="2" />
    </svg>
  );
}

export function NoTimeIcon() {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8" />
      <path d="M6.5 6.5l11 11" />
    </svg>
  );
}

export function TimerIcon() {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="13.5" r="7" />
      <path d="M10 3h4M12 3v3.5M12 13.5V10M18 7.5l1.5-1.5" />
    </svg>
  );
}

export function StopIcon() {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 7h10v10H7z" />
    </svg>
  );
}

export function MoveIcon({ down }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={down ? 'M12 5v14M6 13l6 6 6-6' : 'M12 19V5M6 11l6-6 6 6'} />
    </svg>
  );
}

export function CloseIcon() {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

/** A magnifier, for the Places screen and its search. */
export function SearchIcon() {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="M15 15l5 5" />
    </svg>
  );
}

/** A globe, for the language of the app. */
export function LanguageIcon() {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c-2.6 2.5-3.8 5.5-3.8 9s1.2 6.5 3.8 9c2.6-2.5 3.8-5.5 3.8-9S14.6 5.5 12 3z" />
    </svg>
  );
}

export function SettingsIcon() {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 7h9.5M18.5 7H20M4 17h1.5M10.5 17H20" />
      <circle cx="16" cy="7" r="2.5" />
      <circle cx="8" cy="17" r="2.5" />
    </svg>
  );
}
