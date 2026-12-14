import { useState } from 'react';
import { STOP_TEXTS } from '../formats/walk.js';
import { pickText } from '../i18n/story.js';
import { LANGUAGES } from '../i18n/strings.js';
import { checkStory } from '../library/walkStops.js';
import { ProblemList } from './Import.jsx';
import { PanelTop } from './panels.jsx';
import StoryFields from './StoryFields.jsx';

const EMPTY = Object.fromEntries(STOP_TEXTS.map((name) => [name, '']));

/** The texts as the form needs them: both languages, empty where there is no text. */
export const editableStory = (story) => Object.fromEntries(LANGUAGES.map((code) => [code, story[code] ?? EMPTY]));

/**
 * The texts of a saved stop in both languages. `original` is the story as it was imported or first
 * written. `draft` is kept by the app, so Back loses nothing; only Cancel throws it away.
 */
export default function EditStop({ draft, onDraft, original, alsoIn, text, storyLanguage, onSave, onCancel, onClose }) {
  const [problems, setProblems] = useState([]);
  const [state, setState] = useState('ready'); // 'ready', 'saving' or 'failed'
  const languages = [storyLanguage, ...LANGUAGES.filter((code) => code !== storyLanguage)];
  const change = (code, texts) => onDraft({ ...draft, [code]: { ...draft[code], ...texts } });

  const save = async (event) => {
    event.preventDefault();
    const { value, problems: found } = checkStory(draft, original);
    setProblems(found);
    if (!value) return;
    setState('saving');
    try {
      await onSave(value);
    } catch (error) {
      console.warn('The text could not be saved.', error);
      setState('failed');
    }
  };

  return (
    <form onSubmit={save} noValidate>
      <PanelTop title={text.editText} text={text} onClose={onClose} />
      {alsoIn.length > 0 && (
        <p className="message">
          {text.alsoUsedBy(alsoIn.map((title) => pickText(title, storyLanguage).text).join(', '))}. {text.changesThereToo}
        </p>
      )}
      {languages.map((code) => (
        <fieldset key={code} className="story-language">
          <legend>{text.languageName[code]}</legend>
          {!original[code] && <p className="subtitle">{text.noTranslationYet}</p>}
          <StoryFields
            id={`edit-${code}`}
            language={code}
            texts={draft[code]}
            text={text}
            onChange={(texts) => change(code, texts)}
          />
          {original[code] && STOP_TEXTS.some((name) => draft[code][name] !== original[code][name]) && (
            <button type="button" className="button button-quiet" onClick={() => change(code, original[code])}>
              {text.originalText}
            </button>
          )}
        </fieldset>
      ))}
      <div role="alert">
        {problems.length > 0 && <ProblemList problems={problems} text={text} />}
        {state === 'failed' && <p className="message">{text.saveFailed}</p>}
      </div>
      <div className="actions">
        <button type="button" className="button" onClick={onCancel}>
          {text.cancel}
        </button>
        <button type="submit" className="button button-primary" disabled={state === 'saving'}>
          {text.save}
        </button>
      </div>
    </form>
  );
}
