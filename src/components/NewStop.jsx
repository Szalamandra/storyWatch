import { useState } from 'react';
import { check, stopContent } from '../formats/walk.js';
import { LANGUAGES } from '../i18n/strings.js';
import { newStop } from '../library/walkStops.js';
import { ProblemList } from './Import.jsx';
import { PanelTop } from './panels.jsx';
import PlaceInWalk from './PlaceInWalk.jsx';

export const emptyStop = (language) => ({
  language,
  title: '',
  category: 'residential',
  visitMinutes: '5',
  whatToLookFor: '',
  whyItMatters: '',
  before: '',
});

/** Step 1. The map shows a fixed pin, and the person moves the map under it. */
export function ChoosePlace({ text, onChoose, onCancel }) {
  return (
    <>
      <PanelTop title={text.placeTitle} text={text} onClose={onCancel}>
        <p className="subtitle">{text.placeHint}</p>
      </PanelTop>
      <div className="actions">
        <button type="button" className="button" onClick={onCancel}>
          {text.cancel}
        </button>
        <button type="button" className="button button-primary" onClick={onChoose}>
          {text.placeHere}
        </button>
      </div>
    </>
  );
}

/** Step 2. `draft` is kept by the app, so Back or a look at the map loses no text. */
export function NewStop({ draft, onDraft, walk, text, storyLanguage, onMovePin, onSave, onCancel }) {
  const [problems, setProblems] = useState([]);
  const [state, setState] = useState('ready'); // 'ready', 'saving' or 'failed'
  // The draft can be older than the list: the stop it should stand before may have been removed.
  const before = walk.stops.some(({ id }) => id === draft.before) ? draft.before : '';
  const field = (name) => ({
    id: `new-stop-${name}`,
    value: draft[name],
    onChange: (event) => onDraft({ ...draft, [name]: event.target.value }),
  });

  const save = async (event) => {
    event.preventDefault();
    const { title, whatToLookFor, whyItMatters, language } = draft;
    const { value, problems: found } = check(stopContent, {
      category: draft.category,
      location: { type: 'Point', coordinates: draft.coordinates },
      visitMinutes: draft.visitMinutes === '' ? undefined : Number(draft.visitMinutes),
      reviewStatus: 'draft',
      story: { [language]: { title, whatToLookFor, whyItMatters } },
      sources: [],
    });
    setProblems(found);
    if (!value) return;
    setState('saving');
    try {
      await onSave([newStop(value)], before || null);
    } catch (error) {
      console.warn('The stop could not be saved.', error);
      setState('failed');
    }
  };

  return (
    <form onSubmit={save} noValidate>
      <PanelTop title={text.newStop} text={text} onClose={onCancel} />
      <Field label={text.storyTitle} name="title">
        <input type="text" maxLength={200} lang={draft.language} {...field('title')} />
      </Field>
      <Field label={text.whatToLookFor} name="whatToLookFor">
        <textarea rows={3} maxLength={5000} lang={draft.language} {...field('whatToLookFor')} />
      </Field>
      <Field label={text.whyItMatters} name="whyItMatters">
        <textarea rows={3} maxLength={5000} lang={draft.language} {...field('whyItMatters')} />
      </Field>
      <Field label={text.writtenIn} name="language">
        <select {...field('language')}>
          {LANGUAGES.map((code) => (
            <option key={code} value={code}>
              {text.languageName[code]}
            </option>
          ))}
        </select>
      </Field>
      <Field label={text.kindOfPlace} name="category">
        <select {...field('category')}>
          {Object.entries(text.category).map(([name, label]) => (
            <option key={name} value={name}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      <Field label={text.minutesHere} name="visitMinutes">
        <input type="number" inputMode="numeric" min={0} max={600} {...field('visitMinutes')} />
      </Field>
      <PlaceInWalk
        walk={walk}
        text={text}
        storyLanguage={storyLanguage}
        before={before}
        onBefore={(id) => onDraft({ ...draft, before: id })}
      />
      <div role="alert">
        {problems.length > 0 && <ProblemList problems={problems} text={text} />}
        {state === 'failed' && <p className="message">{text.saveFailed}</p>}
      </div>
      <div className="actions">
        <button type="button" className="button" onClick={onMovePin}>
          {text.movePin}
        </button>
        <button type="submit" className="button button-primary" disabled={state === 'saving'}>
          {text.save}
        </button>
      </div>
    </form>
  );
}

function Field({ label, name, children }) {
  return (
    <div className="field">
      <label htmlFor={`new-stop-${name}`}>{label}</label>
      {children}
    </div>
  );
}
