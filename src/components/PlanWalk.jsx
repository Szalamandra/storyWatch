import { useState } from 'react';
import { AMOUNTS, budgetOf, CATEGORIES } from '../library/planSettings.js';
import { stopsToPlanWith, withinReach } from '../library/plannedWalk.js';
import { withStopTime } from '../library/stopTime.js';
import { PanelTop } from './panels.jsx';
import { Field } from './StoryFields.jsx';

/**
 * The form of the planner. `problem` is what the last search found wrong, see App.jsx.
 * `onFind` gets the stops to choose from. `appStops` are stops of the app that are not in the library:
 * those within reach of the start can be added with `onAddApp`, which is null without a library. `timer` gives
 * the minutes at a stop, by the settings.
 */
export function PlanWalk({ draft, onDraft, library, appStops, timer, text, language, busy, problem, onChooseStart, onAddApp, onFind, onClose }) {
  const { stops, draftCount } = stopsToPlanWith(library, draft);
  const wanted = appStops.filter(({ category }) => draft.categories.includes(category));
  const nearStart = draft.start && onAddApp ? withinReach(draft.start, withStopTime(wanted, timer), budgetOf(draft.budget), draft.loop) : [];
  const [addFailed, setAddFailed] = useState(false);
  const addNear = async () => {
    setAddFailed(false);
    try {
      await onAddApp(nearStart);
    } catch (error) {
      console.warn('The stops could not be saved.', error);
      setAddFailed(true);
    }
  };
  const set = (change) => onDraft({ ...draft, ...change });
  const toggle = (category) =>
    set({
      categories: draft.categories.includes(category)
        ? draft.categories.filter((one) => one !== category)
        : [...draft.categories, category],
    });
  const kilometers = new Intl.NumberFormat(language, { maximumFractionDigits: 1 });
  const [tried, setTried] = useState(false);

  const find = (event) => {
    event.preventDefault();
    setTried(true);
    if (draft.start && stops.length) onFind(stops);
  };

  return (
    <form onSubmit={find} noValidate>
      <PanelTop title={text.planWalk} text={text} onClose={onClose}>
        <p className="subtitle">{text.planHint}</p>
      </PanelTop>
      <div className="field">
        <span className="field-label">{text.planStart}</span>
        <p className="subtitle">{draft.start ? text.startChosen : text.noStartYet}</p>
        <div className="actions">
          <button type="button" className="button" onClick={onChooseStart}>
            {draft.start ? text.changeStart : text.chooseStart}
          </button>
        </div>
        {tried && !draft.start && (
          <p className="message" role="alert">
            {text.startFirst}
          </p>
        )}
      </div>
      <Field id="plan-budget" label={text.planBudget}>
        <select id="plan-budget" value={draft.budget} onChange={(event) => set({ budget: event.target.value })}>
          <optgroup label={text.planTime}>
            {AMOUNTS.minutes.map((minutes) => (
              <option key={minutes} value={`minutes-${minutes}`}>
                {minutes} {text.minutes}
              </option>
            ))}
          </optgroup>
          <optgroup label={text.planDistance}>
            {AMOUNTS.meters.map((meters) => (
              <option key={meters} value={`meters-${meters}`}>
                {kilometers.format(meters / 1000)} km
              </option>
            ))}
          </optgroup>
        </select>
      </Field>
      <Field id="plan-shape" label={text.planShape}>
        <select id="plan-shape" value={draft.loop ? 'loop' : 'oneWay'} onChange={(event) => set({ loop: event.target.value === 'loop' })}>
          <option value="loop">{text.planLoop}</option>
          <option value="oneWay">{text.planOneWay}</option>
        </select>
      </Field>
      <fieldset className="choices choice-grid">
        <legend>{text.planKinds}</legend>
        {CATEGORIES.map((category) => (
          <label key={category} className="choice">
            <input type="checkbox" checked={draft.categories.includes(category)} onChange={() => toggle(category)} />
            <span>{text.category[category]}</span>
          </label>
        ))}
      </fieldset>
      <fieldset className="choices">
        <legend className="visually-hidden">{text.planMore}</legend>
        <label className="choice">
          <input type="checkbox" checked={draft.avoidSteps} onChange={() => set({ avoidSteps: !draft.avoidSteps })} />
          <span>{text.avoidSteps}</span>
        </label>
        <label className="choice">
          <input type="checkbox" checked={draft.drafts} onChange={() => set({ drafts: !draft.drafts })} />
          <span>
            {text.alsoDrafts(draftCount)}
            <small>{text.alsoDraftsHint}</small>
          </span>
        </label>
      </fieldset>
      {nearStart.length > 0 && (
        <div className="field">
          <p className="subtitle">{text.appStopsNearStart(nearStart.length)}</p>
          <div className="actions">
            <button type="button" className="button" onClick={addNear}>
              {text.addThemForPlanning}
            </button>
          </div>
          {addFailed && (
            <p className="message" role="alert">
              {text.stopSaveFailed}
            </p>
          )}
        </div>
      )}
      <div role="status">
        <p className={stops.length ? 'subtitle' : 'message'}>{stops.length ? text.stopsToChooseFrom(stops.length) : text.noStopsToPlan}</p>
        {problem && !busy && <p className="message">{text.planProblem[problem]}</p>}
      </div>
      <div className="actions">
        <button type="submit" className="button button-primary" disabled={busy || stops.length === 0}>
          {busy ? text.calculating : text.findWalk}
        </button>
      </div>
    </form>
  );
}
