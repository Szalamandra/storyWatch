/** Off: an empty target. On: a small dot. Following: a large dot. */
export default function LocationButton({ mode, text, onPress }) {
  return (
    <button type="button" className="location-button" aria-label={text.location[mode]} aria-pressed={mode !== 'off'} onClick={onPress}>
      <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="7" />
        <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
        {mode !== 'off' && <circle className="location-button-dot" cx="12" cy="12" r={mode === 'following' ? 4 : 1.75} />}
      </svg>
    </button>
  );
}
