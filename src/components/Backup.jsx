import { useState } from 'react';
import { MAX_BACKUP_BYTES, readBackup, writeBackup } from '../formats/backup.js';
import { failed } from '../formats/walk.js';
import { pickText } from '../i18n/story.js';
import { loadPreferences } from '../library/preferences.js';
import { saveFile } from '../platform/files.js';

/** The part of Settings that saves and opens backups. */
export function BackupSection({ library, text, onRestore }) {
  const [message, setMessage] = useState(null); // 'backupSaved' or 'backupFailed'

  const save = async () => {
    setMessage(null);
    const now = new Date();
    const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
    try {
      const saved = await saveFile(`storywatch-backup-${day}.json`, writeBackup(library.data, loadPreferences(), now));
      if (saved) setMessage('backupSaved');
    } catch (error) {
      console.warn('The backup could not be saved.', error);
      setMessage('backupFailed');
    }
  };

  return (
    <section className="choices">
      <h3>{text.backups}</h3>
      <p className="subtitle">{library.available ? text.backupsHint : text.libraryUnavailable}</p>
      {library.available && (
        <div className="stack">
          <button type="button" className="button" onClick={save}>
            {text.exportBackup}
          </button>
          <button type="button" className="button" onClick={onRestore}>
            {text.restoreBackup}
          </button>
        </div>
      )}
      <div aria-live="polite">{message && <p className="message">{text[message]}</p>}</div>
    </section>
  );
}

export async function readBackupFile(file) {
  if (file.size > MAX_BACKUP_BYTES) return failed('tooBig');
  try {
    return readBackup(await file.text());
  } catch {
    return failed('unreadable');
  }
}

/** What a checked backup holds and what it would replace. Only its last button changes anything. */
export function RestorePreview({ backup, library, text, language, storyLanguage, replaceLabel, onReplace, cancelLabel, onCancel }) {
  const [state, setState] = useState('ready'); // 'ready', 'restoring' or 'failed'
  const { walks, stops } = backup.library;
  const now = library.data;
  const exportedAt = new Intl.DateTimeFormat(language, { dateStyle: 'long', timeStyle: 'short' }).format(new Date(backup.exportedAt));

  const replace = async () => {
    setState('restoring');
    try {
      await onReplace(backup);
    } catch (error) {
      console.warn('The backup could not be restored.', error);
      setState('failed');
    }
  };

  return (
    <>
      <dl className="pairs">
        <dt>{text.backupDate}</dt>
        <dd>{exportedAt}</dd>
        <dt>{text.backupHolds}</dt>
        <dd>{text.libraryCount(walks.length, stops.length)}</dd>
      </dl>
      <ul className="stop-changes">
        {walks.map(({ id, title }) => {
          const picked = pickText(title, storyLanguage);
          return (
            <li key={id} lang={picked.language}>
              {picked.text}
            </li>
          );
        })}
      </ul>
      <p className="message">
        {now.walks.length > 0 ? text.restoreReplaces(text.libraryCount(now.walks.length, now.stops.length)) : text.restoreIntoEmpty}
      </p>
      {state === 'failed' && (
        <p className="message" role="alert">
          {text.restoreFailed}
        </p>
      )}
      <div className="actions">
        <button type="button" className="button" onClick={onCancel}>
          {cancelLabel}
        </button>
        <button
          type="button"
          className={`button ${now.walks.length > 0 ? 'button-danger' : 'button-primary'}`}
          disabled={state === 'restoring'}
          onClick={replace}
        >
          {replaceLabel}
        </button>
      </div>
    </>
  );
}
