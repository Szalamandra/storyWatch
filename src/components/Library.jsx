import { useRef, useState } from 'react';
import { placeAddresses } from '../formats/placeAddresses.js';
import { failed, MAX_WALK_BYTES, readWalk } from '../formats/walk.js';
import { pickText } from '../i18n/story.js';
import { loadAddresses } from '../library/addressList.js';
import { showWalk } from '../library/library.js';
import { sampleWalk } from '../library/useLibrary.js';
import Dialog from './Dialog.jsx';
import { ImportPreview, ImportProblems } from './Import.jsx';
import WalkTag from './WalkTag.jsx';

/** The list of walks, and importing one. Only `Save` in the preview changes the library. */
/** `onPlan` is null when the map cannot be shown, because the start is chosen on it. */
export default function Library({ library, text, storyLanguage, onOpen, onSave, onDelete, onPlan, onClose }) {
  const [chosenFile, setChosenFile] = useState(null); // what readWalk() returned
  const fileInput = useRef(null);

  const chooseFile = () => fileInput.current.click();
  const readChosen = async (event) => {
    const [file] = event.target.files;
    event.target.value = ''; // so the same file can be chosen again after it was corrected
    if (file) setChosenFile(await readFile(file));
  };

  let title = text.myWalks;
  let titleLanguage;
  if (chosenFile?.file) {
    const picked = pickText(chosenFile.file.walk.title, storyLanguage);
    title = picked.text;
    titleLanguage = picked.language;
  } else if (chosenFile) {
    title = text.importFailed;
  }

  return (
    <Dialog title={title} titleLanguage={titleLanguage} text={text} onClose={onClose}>
      {/* Some apps save .json files as plain text or unknown data, and Android would grey those out. */}
      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json,text/plain,application/octet-stream"
        hidden
        onChange={readChosen}
      />
      {!chosenFile && (
        <WalkList
          library={library}
          text={text}
          storyLanguage={storyLanguage}
          onOpen={onOpen}
          onDelete={onDelete}
          onImport={chooseFile}
          onPlan={onPlan}
        />
      )}
      {chosenFile && !chosenFile.file && (
        <ImportProblems
          problems={chosenFile.problems}
          text={text}
          onChooseAnother={chooseFile}
          onCancel={() => setChosenFile(null)}
        />
      )}
      {chosenFile?.file && (
        <ImportPreview
          file={chosenFile.file}
          warnings={chosenFile.warnings}
          library={library.data}
          text={text}
          storyLanguage={storyLanguage}
          onSave={onSave}
          onCancel={() => setChosenFile(null)}
        />
      )}
    </Dialog>
  );
}

async function readFile(file) {
  if (file.size > MAX_WALK_BYTES) return failed('tooBig');
  try {
    return await placeAddresses(readWalk(await file.text()), loadAddresses);
  } catch {
    return failed('unreadable');
  }
}

function WalkList({ library, text, storyLanguage, onOpen, onDelete, onImport, onPlan }) {
  const { data, available, walk: openWalk } = library;
  const [toDelete, setToDelete] = useState(null);

  return (
    <>
      {!available && <p className="message">{text.libraryUnavailable}</p>}
      {available && data.walks.length === 0 && <p className="subtitle">{text.noWalks}</p>}
      <ul className="rows">
        {data.walks.map(({ id }) => {
          const walk = showWalk(data, id);
          return (
            <li key={id}>
              <WalkRow walk={walk} isOpen={openWalk.id === id && !library.isSample} text={text} storyLanguage={storyLanguage} onOpen={() => onOpen(id)}>
                <button
                  type="button"
                  className="row-action"
                  aria-label={text.deleteWalk(pickText(walk.title, storyLanguage).text)}
                  aria-expanded={toDelete === id}
                  onClick={() => setToDelete(toDelete === id ? null : id)}
                >
                  {text.delete}
                </button>
              </WalkRow>
              {toDelete === id && (
                <div className="confirm" role="group" aria-label={text.deleteQuestion}>
                  <p>{text.deleteQuestion}</p>
                  <div className="actions">
                    <button type="button" className="button" onClick={() => setToDelete(null)}>
                      {text.keep}
                    </button>
                    <button type="button" className="button button-danger" onClick={() => onDelete(id)}>
                      {text.delete}
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
        <li>
          <WalkRow walk={sampleWalk} isOpen={library.isSample} text={text} storyLanguage={storyLanguage} onOpen={() => onOpen(null)} />
        </li>
      </ul>
      {available && (
        <div className="actions">
          {onPlan && (
            <button type="button" className="button" onClick={onPlan}>
              {text.planWalk}
            </button>
          )}
          <button type="button" className="button button-primary" onClick={onImport}>
            {text.importWalk}
          </button>
        </div>
      )}
    </>
  );
}

function WalkRow({ walk, isOpen, text, storyLanguage, onOpen, children }) {
  const title = pickText(walk.title, storyLanguage);
  return (
    <div className="row">
      <button type="button" className="row-main" aria-current={isOpen || undefined} onClick={onOpen}>
        <span className="row-title" lang={title.language}>
          {title.text}
        </span>
        <span className="row-detail">
          {text.stopCount(walk.stops.length)}
          <WalkTag walk={walk} text={text} />
          {isOpen && <strong>{text.openNow}</strong>}
        </span>
      </button>
      {children}
    </div>
  );
}
