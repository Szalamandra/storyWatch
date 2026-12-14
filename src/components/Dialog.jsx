import { useEffect, useRef } from 'react';
import { CloseIcon } from './icons.jsx';

/**
 * A native modal dialog: it traps focus, closes on Escape and Back, and leaves the map mounted.
 * When the title changes, the dialog shows something else, so it starts again at the top.
 */
export default function Dialog({ title, titleLanguage, text, onClose, children }) {
  const dialogRef = useRef(null);
  const titleRef = useRef(null);

  useEffect(() => {
    if (!dialogRef.current.open) dialogRef.current.showModal();
    dialogRef.current.scrollTop = 0;
    titleRef.current.focus({ preventScroll: true });
  }, [title]);

  const close = () => dialogRef.current.close();

  return (
    <dialog
      ref={dialogRef}
      className="dialog"
      aria-labelledby="dialog-title"
      onClose={onClose}
      onClick={(event) => event.target === dialogRef.current && close()}
    >
      <div className="dialog-body">
        <div className="panel-top">
          <h2 id="dialog-title" ref={titleRef} tabIndex={-1} lang={titleLanguage}>
            {title}
          </h2>
          <button type="button" className="icon-button" aria-label={text.close} onClick={close}>
            <CloseIcon />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
