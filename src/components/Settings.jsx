import { useEffect, useRef } from 'react';
import { PREFERENCES } from '../theme/appearance.js';
import { CloseIcon } from './icons.jsx';

/** A native modal dialog: it traps focus, closes on Escape and leaves the map mounted. */
export default function Settings({ text, preference, onPreference, onClose }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!dialogRef.current.open) dialogRef.current.showModal();
  }, []);

  const close = () => dialogRef.current.close();

  return (
    <dialog
      ref={dialogRef}
      className="settings"
      aria-labelledby="settings-title"
      onClose={onClose}
      onClick={(event) => event.target === dialogRef.current && close()}
    >
      <div className="settings-body">
        <div className="panel-top">
          <h2 id="settings-title">{text.settings}</h2>
          <button type="button" className="icon-button" aria-label={text.close} onClick={close}>
            <CloseIcon />
          </button>
        </div>
        <fieldset className="choices">
          <legend>{text.appearance}</legend>
          {PREFERENCES.map((value) => (
            <label key={value} className="choice">
              <input
                type="radio"
                name="appearance"
                value={value}
                checked={value === preference}
                onChange={() => onPreference(value)}
              />
              <span>
                {text[value]}
                {value === 'system' && <small>{text.systemHint}</small>}
              </span>
            </label>
          ))}
        </fieldset>
      </div>
    </dialog>
  );
}
