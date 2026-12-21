import { useState } from 'react';
import { check, walkContent } from '../formats/walk.js';
import { pickText } from '../i18n/story.js';
import { useWalkDescription } from '../library/walkDescription.js';
import { walkTotals } from '../map/walkMath.js';
import { AreaText } from './AreaText.jsx';
import { Pictogram } from './icons.jsx';
import { AreaTexts, PanelTop } from './panels.jsx';
import { Field } from './StoryFields.jsx';

/**
 * The walk the planner found, shown on the map and not saved yet. `result` has `leftOut` and
 * `budget`; `walk` is in the shape of showWalk(). `onAnother` asks for another mix of stops, and
 * `onPrevious` goes back to the walk found before; it is null for the first one. `area` is what
 * Wikipedia was asked about the area of the start, or null (App.jsx, areaSearch). Wikipedia is offered only where
 * the app has no text of its own on the areas of the walk; `onSave(title, withArea)` says if it was.
 */
export function PlannedWalk({
  walk,
  result,
  candidates,
  text,
  language,
  storyLanguage,
  busy,
  problem,
  onChange,
  onAnother,
  onPrevious,
  area,
  onLookForAreas,
  onChooseArea,
  onLeaveOutArea,
  onSave,
  onBack,
  onClose,
}) {
  const [title, setTitle] = useState(() => defaultTitle(result.budget, text, language));
  const [state, setState] = useState('ready'); // 'ready', 'saving', 'failed' or 'badTitle'
  const totals = walkTotals(walk);
  const total = totals.walkingMinutes + totals.visitMinutes;
  const format = new Intl.NumberFormat(language, { maximumFractionDigits: 1 });
  const description = useWalkDescription(walk, storyLanguage);
  const areas = description?.areas ?? [];
  const titleOf = (stop) => pickText(stop.story, storyLanguage);
  const over = result.budget.minutes ? total - result.budget.minutes : Math.round(totals.kilometers * 1000) - result.budget.meters;
  const ids = walk.stops.map(({ id }) => id);

  const save = async () => {
    const titles = { [language]: title };
    if (!check(walkContent.shape.title, titles).value) {
      setState('badTitle');
      return;
    }
    setState('saving');
    try {
      await onSave(titles, !areas.length);
    } catch (error) {
      console.warn('The walk could not be saved.', error);
      setState('failed');
    }
  };

  return (
    <>
      <PanelTop title={text.plannedTitle} text={text} onClose={onClose}>
        <p className="subtitle">{text.howManyFit(walk.stops.length, candidates.length, budgetText(result.budget, text, format))}</p>
      </PanelTop>
      <dl className="facts">
        <Fact label={text.distance} value={`${format.format(totals.kilometers)} km`} />
        <Fact label={text.walking} value={`${totals.walkingMinutes} ${text.minutes}`} />
        {walk.route.climb !== undefined && <Fact label={text.climb} value={`${walk.route.climb} m`} />}
        <Fact label={text.atStops} value={`${totals.visitMinutes} ${text.minutes}`} />
      </dl>
      {walk.route.climb === undefined && <p className="subtitle">{text.noClimb}</p>}
      {over > 0 && (
        <p className="message">
          {result.budget.minutes ? text.longerBy(`${over} ${text.minutes}`) : text.longerBy(`${format.format(over / 1000)} km`)}
        </p>
      )}
      <div className="actions">
        <button type="button" className="button" disabled={busy || !onPrevious} onClick={onPrevious}>
          {text.previousWalk}
        </button>
        <button type="button" className="button" disabled={busy} onClick={onAnother}>
          {busy ? text.calculating : text.anotherWalk}
        </button>
      </div>
      <div role="status">{problem && !busy && <p className="message">{text.planProblem[problem]}</p>}</div>
      {/* `The walk`: what the app can say about the walk from its stops. It shows once it is worked out. */}
      {description?.text && (
        <section className="passage">
          <h3>{text.theWalk}</h3>
          <p className="made-by-app">{text.madeByApp}</p>
          <p lang={storyLanguage}>{description.text}</p>
        </section>
      )}
      <ol className="rows">
        {walk.stops.map((stop, index) => {
          const story = titleOf(stop);
          return (
            <li key={stop.id} id={`planned-${stop.id}`} tabIndex={-1} className="row">
              <span className="row-main row-stop">
                <span className="arch" aria-hidden="true">
                  <Pictogram category={stop.category} />
                  <span className="arch-number">{index + 1}</span>
                </span>
                <span>
                  <span className="row-title" lang={story.language}>
                    {story.text.title}
                  </span>
                  <span className="row-detail">
                    {text.category[stop.category]}, {stop.visitMinutes} {text.minutes}
                    {stop.reviewStatus === 'draft' && <>, {text.draft.toLocaleLowerCase(language)}</>}
                  </span>
                </span>
              </span>
              {walk.stops.length > 1 && (
                <button
                  type="button"
                  className="row-action"
                  disabled={busy}
                  aria-label={text.leaveOutStop(story.text.title)}
                  onClick={() => onChange(ids.filter((id) => id !== stop.id))}
                >
                  {text.leaveOut}
                </button>
              )}
            </li>
          );
        })}
      </ol>
      {result.leftOut.length > 0 && (
        <section className="passage">
          <h3>{text.notInWalk}</h3>
          <ul className="rows">
            {result.leftOut.map(({ id, extra }) => {
              const stop = candidates.find((candidate) => candidate.id === id);
              const story = titleOf(stop);
              let cost = text.tooFarAway;
              if (extra) {
                cost = result.budget.minutes
                  ? `+${Math.max(1, Math.round(extra.minutes))} ${text.minutes}`
                  : `+${format.format(Math.max(0.1, extra.meters / 1000))} km`;
              }
              return (
                <li key={id} id={`left-${id}`} tabIndex={-1} className="row">
                  <span className="row-main">
                    <span className="row-title" lang={story.language}>
                      {story.text.title}
                    </span>
                    <span className="row-detail">{cost}</span>
                  </span>
                  {extra && (
                    <button
                      type="button"
                      className="row-action row-action-plain"
                      disabled={busy}
                      aria-label={text.addAnywayStop(story.text.title)}
                      onClick={() => onChange([...ids, id])}
                    >
                      {text.addAnyway}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <AreaTexts areas={areas} text={text} storyLanguage={storyLanguage} />
      {description && !areas.length && (
        <AboutArea
          area={area}
          text={text}
          storyLanguage={storyLanguage}
          onLook={onLookForAreas}
          onChoose={onChooseArea}
          onLeaveOut={onLeaveOutArea}
        />
      )}
      <Field id="planned-title" label={text.walkTitle}>
        <input id="planned-title" type="text" maxLength={200} lang={language} value={title} onChange={(event) => setTitle(event.target.value)} />
      </Field>
      <div role="alert">
        {state === 'badTitle' && <p className="message">{text.titleNeeded}</p>}
        {state === 'failed' && <p className="message">{text.saveFailed}</p>}
      </div>
      <div className="actions">
        <button type="button" className="button" onClick={onBack}>
          {text.changePlan}
        </button>
        <button type="button" className="button button-primary" disabled={busy || state === 'saving'} onClick={save}>
          {text.saveWalk}
        </button>
      </div>
    </>
  );
}

/**
 * `About the area`: after a tap, the Wikipedia articles about areas near the start, to choose one
 * whose opening is saved with the walk. Nothing is asked before the tap.
 */
function AboutArea({ area, text, storyLanguage, onLook, onChoose, onLeaveOut }) {
  const status = area?.status;
  const opening = area?.opening;
  const chosen = area?.areas.find(({ id }) => id === area.chosenId);
  return (
    <section className="passage" aria-labelledby="about-area-title">
      <h3 id="about-area-title">{text.aboutArea}</h3>
      {status !== 'found' && <p className="subtitle">{text.aboutAreaHint}</p>}
      <div role="status">
        {status === 'looking' && <p className="subtitle">{text.looking}</p>}
        {status === 'found' && area.areas.length === 0 && <p className="subtitle">{text.noAreas}</p>}
      </div>
      <div role="alert">{status === 'failed' && <p className="message">{text.wikipediaUnreachable}</p>}</div>
      {(!status || status === 'failed') && (
        <div className="actions">
          <button type="button" className="button" onClick={onLook}>
            {status === 'failed' ? text.tryAgain : text.lookOnWikipedia}
          </button>
        </div>
      )}
      {status === 'found' && area.areas.length > 0 && (
        <>
          <p className="subtitle">{text.areaChoiceHint}</p>
          <div className="pick-list">
            {area.areas.map((place) => {
              const name = pickText(place.titles, storyLanguage);
              const pressed = place.id === area.chosenId;
              return (
                <button
                  key={place.id}
                  type="button"
                  className="pick"
                  aria-pressed={pressed}
                  lang={name.language}
                  onClick={() => (pressed ? onLeaveOut() : onChoose(place))}
                >
                  {name.text}
                </button>
              );
            })}
          </div>
        </>
      )}
      {chosen && (
        <>
          <div role="status">
            {opening.status === 'looking' && <p className="subtitle">{text.looking}</p>}
            {opening.status === 'none' && <p className="subtitle">{text.openingMissing}</p>}
          </div>
          <div role="alert">{opening.status === 'failed' && <p className="message">{text.wikipediaUnreachable}</p>}</div>
          {opening.status === 'found' && <AreaText area={opening.area} text={text} storyLanguage={storyLanguage} />}
          <div className="actions">
            {opening.status === 'failed' && (
              <button type="button" className="button" onClick={() => onChoose(chosen)}>
                {text.tryAgain}
              </button>
            )}
            <button type="button" className="button" onClick={onLeaveOut}>
              {text.leaveOut}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

function Fact({ label, value }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

const budgetText = (budget, text, format) =>
  budget.minutes ? `${budget.minutes} ${text.minutes}` : `${format.format(budget.meters / 1000)} km`;

const defaultTitle = (budget, text, language) =>
  text.plannedWalkName(budgetText(budget, text, new Intl.NumberFormat(language, { maximumFractionDigits: 1 })));
