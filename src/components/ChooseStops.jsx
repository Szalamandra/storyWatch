import { useMemo, useState } from 'react';
import { placeAddresses } from '../formats/placeAddresses.js';
import { failed, MAX_WALK_BYTES, readStops } from '../formats/walk.js';
import { pickText } from '../i18n/story.js';
import { loadAddresses } from '../library/addressList.js';
import { showStop } from '../library/library.js';
import { MOST_STOPS, stopsFromFile, stopsFromLibrary } from '../library/walkStops.js';
import Dialog from './Dialog.jsx';
import { ImportProblems, ProblemList, SuggestTick } from './Import.jsx';
import PlaceInWalk from './PlaceInWalk.jsx';

/** Reads a file of stops, or takes the stops out of a walk file. */
export async function readStopsFile(file, walk) {
  if (file.size > MAX_WALK_BYTES) return failed('tooBig');
  try {
    const result = await placeAddresses(readStops(await file.text()), loadAddresses);
    return result.file?.illustrative && !walk.illustrative ? failed('sampleStops') : result;
  } catch {
    return failed('unreadable');
  }
}

/** Stops to tick. `fromFile` is what readStopsFile() returned, or null to choose from other walks. */
export default function ChooseStops({ fromFile, library, walk, text, storyLanguage, onAdd, onChooseAnother, onClose }) {
  const title = fromFile ? text.importStops : text.fromMyWalks;
  if (fromFile && !fromFile.file) {
    return (
      <Dialog title={text.importFailed} text={text} onClose={onClose}>
        <ImportProblems problems={fromFile.problems} text={text} onChooseAnother={onChooseAnother} onCancel={onClose} />
      </Dialog>
    );
  }
  return (
    <Dialog title={title} text={text} onClose={onClose}>
      <Choices {...{ fromFile, library, walk, text, storyLanguage, onAdd, onClose }} />
    </Dialog>
  );
}

function Choices({ fromFile, library, walk, text, storyLanguage, onAdd, onClose }) {
  const choices = useMemo(
    () => (fromFile ? stopsFromFile(fromFile.file.stops, library, walk.id) : stopsFromLibrary(library, walk.id)),
    [fromFile, library, walk.id],
  );
  const canChoose = ({ inWalk, change }) => !inWalk || change === 'changed';
  // A file was chosen for its stops. From other walks, people pick one or two.
  const [chosen, setChosen] = useState(() => new Set(fromFile ? choices.filter(canChoose) : []));
  const [before, setBefore] = useState('');
  const [suggest, setSuggest] = useState(false);
  const [state, setState] = useState('ready'); // 'ready', 'saving' or 'failed'

  const toggle = (choice) => {
    const next = new Set(chosen);
    if (!next.delete(choice)) next.add(choice);
    setChosen(next);
  };
  const full = walk.stops.length + [...chosen].filter(({ inWalk }) => !inWalk).length > MOST_STOPS;

  const add = async () => {
    setState('saving');
    try {
      await onAdd(choices.filter((choice) => chosen.has(choice)), before || null, { suggest });
    } catch (error) {
      console.warn('The stops could not be saved.', error);
      setState('failed');
    }
  };

  return (
    <>
      <ul className="rows">
        {choices.map((choice) => {
          const { record, change, inWalk, isEdited, losesCheck, alsoIn, maybeSameAs } = choice;
          const story = pickText(showStop(record).story, storyLanguage);
          const titles = alsoIn.map((walkTitle) => pickText(walkTitle, storyLanguage).text).join(', ');
          return (
            <li key={record.id}>
              <label className="choice">
                <input type="checkbox" checked={chosen.has(choice)} disabled={!canChoose(choice)} onChange={() => toggle(choice)} />
                <span>
                  <span lang={story.language}>{story.text.title}</span>
                  {inWalk && <small>{change === 'changed' ? text.newTextForStop : text.alreadyInWalk}</small>}
                  {change === 'changed' && isEdited && <small>{text.yourTextStays}</small>}
                  {losesCheck && <small>{text.losesCheck}</small>}
                  {alsoIn.length > 0 && <small>{text.alsoUsedBy(titles)}</small>}
                  {change === 'changed' && alsoIn.length > 0 && <small>{text.changesThereToo}</small>}
                  {maybeSameAs && <small>{text.maybeDuplicate(pickText(maybeSameAs, storyLanguage).text.title)}</small>}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {fromFile?.warnings.length > 0 && (
        <section className="passage">
          <h3>{text.warnings}</h3>
          <ProblemList problems={fromFile.warnings} text={text} />
        </section>
      )}
      <PlaceInWalk walk={walk} text={text} storyLanguage={storyLanguage} before={before} onBefore={setBefore} />
      {fromFile && !fromFile.file.illustrative && <SuggestTick checked={suggest} onChange={setSuggest} text={text} />}
      <div role="alert">
        {full && <p className="message">{text.tooManyStops(MOST_STOPS)}</p>}
        {state === 'failed' && <p className="message">{text.saveFailed}</p>}
      </div>
      <div className="actions">
        <button type="button" className="button" onClick={onClose}>
          {text.cancel}
        </button>
        <button
          type="button"
          className="button button-primary"
          disabled={chosen.size === 0 || full || state === 'saving'}
          onClick={add}
        >
          {text.addStops(chosen.size)}
        </button>
      </div>
    </>
  );
}
