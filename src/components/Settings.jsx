import { useEffect, useRef, useState } from 'react';
import { STORY_LANGUAGES } from '../i18n/story.js';
import { LANGUAGES } from '../i18n/strings.js';
import { pathsDate } from '../routing/router.js';
import { STOP_TIME_KINDS, TIMER } from '../library/stopTime.js';
import { PREFERENCES } from '../theme/appearance.js';
import { BackupSection, readBackupFile, RestorePreview } from './Backup.jsx';
import Dialog from './Dialog.jsx';
import { ListenIcon, NoTimeIcon, StopTimeIcon, TimerIcon } from './icons.jsx';
import { ImportProblems } from './Import.jsx';

export default function Settings({ text, language, library, storyLanguage, onRestore, onClose, ...choices }) {
  const [chosenFile, setChosenFile] = useState(null); // what readBackup() returned
  const fileInput = useRef(null);

  const chooseFile = () => fileInput.current.click();
  const readChosen = async (event) => {
    const [file] = event.target.files;
    event.target.value = '';
    if (file) setChosenFile(await readBackupFile(file));
  };

  let title = text.settings;
  if (chosenFile) title = chosenFile.file ? text.restoreBackup : text.restoreRefused;

  return (
    <Dialog title={title} text={text} onClose={onClose}>
      {/* As in Library.jsx: some apps save .json files as plain text or unknown data. */}
      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json,text/plain,application/octet-stream"
        hidden
        onChange={readChosen}
      />
      {!chosenFile && (
        <>
          <Preferences text={text} language={language} {...choices} />
          <BackupSection library={library} text={text} onRestore={chooseFile} />
          <MapData text={text} language={language} />
        </>
      )}
      {chosenFile && !chosenFile.file && (
        <ImportProblems
          problems={chosenFile.problems}
          hint={text.restoreRefusedHint}
          text={text}
          onChooseAnother={chooseFile}
          onCancel={() => setChosenFile(null)}
        />
      )}
      {chosenFile?.file && (
        <RestorePreview
          backup={chosenFile.file}
          library={library}
          text={text}
          language={language}
          storyLanguage={storyLanguage}
          replaceLabel={text.replace}
          onReplace={onRestore}
          cancelLabel={text.cancel}
          onCancel={() => setChosenFile(null)}
        />
      )}
    </Dialog>
  );
}

/** The credit that the licences of the path and height data ask for. */
function MapData({ text, language }) {
  const [date, setDate] = useState(null);
  useEffect(() => {
    pathsDate().then(setDate, (error) => console.warn('No date for the path data.', error));
  }, []);
  return (
    <section className="choices">
      <h3>{text.mapData}</h3>
      <p className="subtitle">{text.mapDataHint}</p>
      {date && (
        <p className="subtitle">{text.mapDataDate(new Intl.DateTimeFormat(language, { dateStyle: 'long' }).format(new Date(date)))}</p>
      )}
      <p className="subtitle">{text.mapDataCredit}</p>
      <ul className="sources">
        <li>
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            © OpenStreetMap
          </a>
        </li>
        <li>
          <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">
            Open Database License (ODbL)
          </a>
        </li>
      </ul>
    </section>
  );
}

function Preferences({ text, preference, onPreference, language, onLanguage, storyChoice, onStoryChoice, stopTime, onStopTime }) {
  return (
    <>
      <Choices
        name="appearance"
        legend={text.appearance}
        values={PREFERENCES}
        labels={text}
        hints={{ system: text.systemHint }}
        chosen={preference}
        onChoose={onPreference}
      />
      {/* The same choice as the EN and HU buttons of the header. */}
      <Choices
        name="app-language"
        legend={text.appLanguage}
        values={LANGUAGES}
        labels={text.appLanguageChoice}
        chosen={language}
        onChoose={onLanguage}
      />
      <Choices
        name="story-language"
        legend={text.storyLanguage}
        values={STORY_LANGUAGES}
        labels={text.storyLanguageChoice}
        chosen={storyChoice}
        onChoose={onStoryChoice}
      />
      <StopTime text={text} stopTime={stopTime} onStopTime={onStopTime} />
    </>
  );
}

const STOP_TIME_ICONS = { own: StopTimeIcon, none: NoTimeIcon, reading: ListenIcon, minutes: TimerIcon };

/** How long to count at each stop. Choosing `Set minutes` opens a slider under it. */
function StopTime({ text, stopTime, onStopTime }) {
  const { kind, minutes } = stopTime;
  return (
    <fieldset className="choices stop-time">
      <legend>{text.stopTime}</legend>
      {STOP_TIME_KINDS.map((value) => {
        const Icon = STOP_TIME_ICONS[value];
        const hint = text.stopTimeHint[value];
        return (
          <div key={value} className="choice-block">
            <label className="choice">
              <input
                type="radio"
                name="stop-time"
                value={value}
                checked={value === kind}
                onChange={() => onStopTime({ kind: value, minutes })}
              />
              <Icon />
              <span>
                {text.stopTimeChoice[value]}
                <small>{typeof hint === 'function' ? hint(minutes) : hint}</small>
              </span>
            </label>
            {value === 'minutes' && kind === 'minutes' && (
              <div className="stop-time-slider">
                <input
                  id="stop-time-minutes"
                  type="range"
                  min={TIMER.min}
                  max={TIMER.max}
                  step={1}
                  value={minutes}
                  aria-label={text.stopTimeSlider}
                  aria-valuetext={`${minutes} ${text.minutes}`}
                  onChange={(event) => onStopTime({ kind, minutes: Number(event.target.value) })}
                />
                <output htmlFor="stop-time-minutes">
                  {minutes} {text.minutes}
                </output>
              </div>
            )}
          </div>
        );
      })}
    </fieldset>
  );
}

function Choices({ name, legend, values, labels, hints = {}, chosen, onChoose }) {
  return (
    <fieldset className="choices">
      <legend>{legend}</legend>
      {values.map((value) => (
        <label key={value} className="choice">
          <input
            type="radio"
            name={name}
            value={value}
            checked={value === chosen}
            onChange={() => onChoose(value)}
          />
          <span>
            {labels[value]}
            {hints[value] && <small>{hints[value]}</small>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
