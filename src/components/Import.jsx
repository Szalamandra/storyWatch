import { useMemo, useState } from 'react';
import { describeProblem } from '../formats/describeProblem.js';
import { pickText } from '../i18n/story.js';
import { planImport } from '../library/importPlan.js';

const MOST_LINES = 40;

export function ImportProblems({ problems, text, hint = text.importFailedHint, onChooseAnother, onCancel }) {
  return (
    <>
      <p className="subtitle">{hint}</p>
      <ProblemList problems={problems} text={text} />
      <div className="actions">
        <button type="button" className="button" onClick={onCancel}>
          {text.cancel}
        </button>
        <button type="button" className="button button-primary" onClick={onChooseAnother}>
          {text.chooseAnother}
        </button>
      </div>
    </>
  );
}

export function ProblemList({ problems, text }) {
  return (
    <ul className="problems">
      {problems.slice(0, MOST_LINES).map((problem, index) => (
        <li key={index}>{describeProblem(problem, text)}</li>
      ))}
      {problems.length > MOST_LINES && <li>{text.moreProblems(problems.length - MOST_LINES)}</li>}
    </ul>
  );
}

export function SuggestTick({ checked, onChange, text }) {
  return (
    <label className="choice">
      <input type="checkbox" checked={checked} onChange={() => onChange(!checked)} />
      <span>
        {text.useAllInPlans}
        <small>{text.useAllInPlansHint}</small>
      </span>
    </label>
  );
}

/** Shows exactly what `Save` will do: both use the same plan. */
export function ImportPreview({ file, warnings, library, text, storyLanguage, onSave, onCancel }) {
  const [suggest, setSuggest] = useState(false);
  const plan = useMemo(() => planImport(file, library, { suggest }), [file, library, suggest]);
  const [state, setState] = useState('ready'); // 'ready', 'saving' or 'failed'
  const pick = (texts) => pickText(texts, storyLanguage);
  const titleOf = (story) => pick(story).text.title;

  const { walk } = file;
  const subtitle = walk.subtitle && pick(walk.subtitle);
  const languages = ['en', 'hu'].filter((code) => walk.stops.some((stop) => stop.story[code]));
  const sources = walk.overview.sources.length + walk.stops.reduce((sum, stop) => sum + stop.sources.length, 0);
  const nothingToSave = plan.status === 'identical';
  // "New" beside every stop of a new walk would say nothing.
  const showChanges = plan.stopPlans.some(({ change }) => change !== 'new');

  const save = async (asCopy) => {
    setState('saving');
    try {
      await onSave(asCopy ? planImport(file, library, { asCopy: true, suggest }) : plan);
    } catch (error) {
      console.warn('The walk could not be saved.', error);
      setState('failed');
    }
  };

  return (
    <>
      {subtitle && (
        <p className="subtitle" lang={subtitle.language}>
          {subtitle.text}
        </p>
      )}
      <p className="message">{text.importStatus[plan.status]}</p>
      <dl className="pairs">
        <dt>{text.stops}</dt>
        <dd>{walk.stops.length}</dd>
        <dt>{text.languagesInFile}</dt>
        <dd>{languages.map((code) => text.languageName[code]).join(', ')}</dd>
        <dt>{text.sourceCount}</dt>
        <dd>{sources}</dd>
      </dl>
      {!walk.route && !nothingToSave && <p className="subtitle">{text.routeWillBeCalculated}</p>}

      <ol className="stop-changes">
        {plan.stopPlans.map(({ change, record: { base: { story: title } }, isEdited, losesCheck, alsoIn, maybeSameAs }, index) => (
          <li key={index}>
            <span lang={pick(title).language}>{titleOf(title)}</span>
            {showChanges && <span className="tag">{text.stopChange[change]}</span>}
            {change === 'changed' && isEdited && <small>{text.yourTextStays}</small>}
            {losesCheck && <small>{text.losesCheck}</small>}
            {change === 'changed' && alsoIn.length > 0 && (
              <small>{text.alsoUsedBy(alsoIn.map((walkTitle) => pick(walkTitle).text).join(', '))}</small>
            )}
            {maybeSameAs && <small>{text.maybeDuplicate(titleOf(maybeSameAs))}</small>}
          </li>
        ))}
      </ol>
      {plan.droppedTitles.length > 0 && (
        <p className="message">{text.removedStops(plan.droppedTitles.map(titleOf).join(', '))}</p>
      )}

      {warnings.length > 0 && (
        <section className="passage">
          <h3>{text.warnings}</h3>
          <ProblemList problems={warnings} text={text} />
        </section>
      )}
      {!file.illustrative && !nothingToSave && <SuggestTick checked={suggest} onChange={setSuggest} text={text} />}
      {state === 'failed' && (
        <p className="message" role="alert">
          {text.saveFailed}
        </p>
      )}

      {plan.canCopy && !nothingToSave && <p className="subtitle">{text.copyHint}</p>}
      <div className="actions actions-wrap">
        <button type="button" className="button" onClick={onCancel}>
          {text.cancel}
        </button>
        {plan.canCopy && !nothingToSave && (
          <button type="button" className="button" disabled={state === 'saving'} onClick={() => save(true)}>
            {text.saveAsCopy}
          </button>
        )}
        {!nothingToSave && (
          <button type="button" className="button button-primary" disabled={state === 'saving'} onClick={() => save(false)}>
            {plan.status === 'update' ? text.update : text.save}
          </button>
        )}
      </div>
    </>
  );
}
