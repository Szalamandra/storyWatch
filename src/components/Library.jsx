import { useRef, useState } from 'react';
import { placeAddresses } from '../formats/placeAddresses.js';
import { failed, MAX_WALK_BYTES, readWalk } from '../formats/walk.js';
import { pickText } from '../i18n/story.js';
import { loadAddresses } from '../library/addressList.js';
import { planDelete, showWalk } from '../library/library.js';
import { sampleWalk } from '../library/useLibrary.js';
import Dialog from './Dialog.jsx';
import { ImportPreview, ImportProblems } from './Import.jsx';
import WalkTag from './WalkTag.jsx';

/**
 * The list of walks, and importing one. Only `Save` in the preview changes the library. `onPlan` and
 * `onDiscover` are null when the map cannot be shown, because their point is chosen on it. `catalogue` has the walks
 * that come with the app: adding one is importing its file.
 */
export default function Library({ library, catalogue, text, storyLanguage, onOpen, onSave, onDelete, onPlan, onDiscover, onClose }) {
  const [chosenFile, setChosenFile] = useState(null); // what readWalk() returned
  const fileInput = useRef(null);

  const chooseFromApp = async (name) => {
    try {
      setChosenFile(await catalogue.readWalk(name));
    } catch (error) {
      console.warn(`The walk ${name} cannot be read.`, error);
      setChosenFile(failed('unreadable'));
    }
  };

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
          onDiscover={onDiscover}
        />
      )}
      {!chosenFile && library.available && (
        <WalksInApp walks={catalogue.walks} library={library.data} text={text} storyLanguage={storyLanguage} onChoose={chooseFromApp} />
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

function WalkList({ library, text, storyLanguage, onOpen, onDelete, onImport, onPlan, onDiscover }) {
  const { data, available, walk: openWalk } = library;
  const [toDelete, setToDelete] = useState(null);
  const [withStops, setWithStops] = useState(false);
  const askDelete = (id) => {
    setToDelete(toDelete === id ? null : id);
    setWithStops(false);
  };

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
                  onClick={() => askDelete(id)}
                >
                  {text.delete}
                </button>
              </WalkRow>
              {toDelete === id && (
                <DeleteWalk
                  walk={walk}
                  ownStops={planDelete(data, id, { withStops: true }).stopIds.length}
                  withStops={withStops}
                  onWithStops={setWithStops}
                  text={text}
                  onKeep={() => setToDelete(null)}
                  onDelete={() => onDelete(id, { withStops })}
                />
              )}
            </li>
          );
        })}
        <li>
          <WalkRow walk={sampleWalk} isOpen={library.isSample} text={text} storyLanguage={storyLanguage} onOpen={() => onOpen(null)} />
        </li>
      </ul>
      {available && (
        <div className="actions actions-wrap">
          {onPlan && (
            <button type="button" className="button" onClick={onPlan}>
              {text.planWalk}
            </button>
          )}
          {onDiscover && (
            <button type="button" className="button" onClick={onDiscover}>
              {text.discoverPlaces}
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

/**
 * The stops of a deleted walk stay on the map, unless the person ticks that they go too. Those of a
 * made-up walk always go, if no other walk has them.
 */
function DeleteWalk({ walk, ownStops, withStops, onWithStops, text, onKeep, onDelete }) {
  const question = walk.illustrative || ownStops === 0 ? text.deleteMadeUpQuestion : text.deleteQuestion;
  return (
    <div className="confirm" role="group" aria-label={question}>
      <p>{question}</p>
      {!walk.illustrative && ownStops > 0 && (
        <label className="choice">
          <input type="checkbox" checked={withStops} onChange={() => onWithStops(!withStops)} />
          <span>{text.alsoDeleteStops(ownStops)}</span>
        </label>
      )}
      <div className="actions">
        <button type="button" className="button" onClick={onKeep}>
          {text.keep}
        </button>
        <button type="button" className="button button-danger" onClick={onDelete}>
          {text.delete}
        </button>
      </div>
    </div>
  );
}

/** Walks that come with the app and are not in the library yet. Choosing one shows the import preview. */
function WalksInApp({ walks, library, text, storyLanguage, onChoose }) {
  const shown = walks.filter(({ id }) => !library.walks.some((walk) => walk.id === id));
  if (!shown.length) return null;
  return (
    <section className="passage">
      <h3>{text.walksInApp}</h3>
      <p>{text.walksInAppHint}</p>
      <ul className="rows">
        {shown.map(({ name, title, stops, reviewed }) => {
          const picked = pickText(title, storyLanguage);
          return (
            <li key={name}>
              <div className="row">
                <button type="button" className="row-main" onClick={() => onChoose(name)}>
                  <span className="row-title" lang={picked.language}>
                    {picked.text}
                  </span>
                  <span className="row-detail">
                    {text.stopCount(stops)}
                    {reviewed < stops && <span className="tag">{text.draft}</span>}
                  </span>
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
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
