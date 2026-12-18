import { Fragment, useId, useMemo, useRef, useState } from 'react';
import { pickText } from '../i18n/story.js';
import { LANGUAGES, strings } from '../i18n/strings.js';
import { MOST_STOPS } from '../library/walkStops.js';
import { routeMissesStops, walkTotals } from '../map/walkMath.js';
import { findStyles, styleMatcher, useStyles } from '../library/styles.js';
import { lastWord, storyParts, withoutChecks, withoutMarks } from './uncertain.js';
import { AreaText } from './AreaText.jsx';
import { CloseIcon, MoveIcon, Pictogram } from './icons.jsx';
import Listen from './Listen.jsx';
import PlaceInWalk from './PlaceInWalk.jsx';
import SavedMap from './SavedMap.jsx';
import { canSaveMaps } from '../map/offlineMap.js';
import WalkTag from './WalkTag.jsx';

// `language` is the language of the app, `storyLanguage` the wanted one for the stories.

/** `onCalculate` is null for the built-in sample. */
export function WalkSummary({
  walk,
  text,
  language,
  storyLanguage,
  routeProblem,
  onCalculate,
  onAbout,
  onStart,
  onStops,
  onLibrary,
}) {
  const totals = walkTotals(walk);
  const title = pickText(walk.title, storyLanguage);
  const subtitle = walk.subtitle && pickText(walk.subtitle, storyLanguage);
  const distance = new Intl.NumberFormat(language, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  return (
    <>
      <div className="title-line">
        <h2 id="panel-title" tabIndex={-1} lang={title.language}>
          {title.text}
        </h2>
        <WalkTag walk={walk} text={text} />
      </div>
      {subtitle && (
        <p className="subtitle" lang={subtitle.language}>
          {subtitle.text}
        </p>
      )}
      <dl className="facts">
        {walk.route && (
          <>
            <Fact label={text.distance} value={`${distance.format(totals.kilometers)} km`} />
            <Fact label={text.walking} value={`${totals.walkingMinutes} ${text.minutes}`} />
          </>
        )}
        <Fact label={text.atStops} value={`${totals.visitMinutes} ${text.minutes}`} />
        <Fact label={text.stops} value={totals.stopCount} />
      </dl>
      <RouteState {...{ walk, text, storyLanguage, routeProblem, onCalculate }} />
      <div className="actions">
        {/* A walk planned in the app has no overview, as nobody has written one, but it may have its area. */}
        {(walk.overview || walk.area) && (
          <button type="button" className="button" id="about-walk" onClick={onAbout}>
            {text.aboutWalk}
          </button>
        )}
        <button type="button" className="button button-primary" onClick={onStart}>
          {text.startWalk}
        </button>
      </div>
      <div className="actions">
        <button type="button" className="button button-quiet" id="show-stops" onClick={onStops}>
          {text.showStops}
        </button>
        <button type="button" className="button button-quiet" onClick={onLibrary}>
          {text.myWalks}
        </button>
      </div>
    </>
  );
}


/** Says what is wrong with the route, and offers to calculate one that fits. */
function RouteState({ walk, text, storyLanguage, routeProblem, onCalculate }) {
  const [busy, setBusy] = useState(false);
  const misses = routeMissesStops(walk);
  const otherOrder = Boolean(walk.ownOrder && walk.route && !walk.route.isCalculated);
  if (walk.route && !misses && !otherOrder) return null;

  const calculate = async () => {
    setBusy(true);
    try {
      await onCalculate();
    } finally {
      setBusy(false);
    }
  };
  const stop = walk.stops.find(({ id }) => id === routeProblem?.stopId);
  const place = stop ? pickText(stop.story, storyLanguage).text.title : text.startOfWalk;
  return (
    <>
      {!walk.route && !routeProblem && <p className="subtitle">{text.noRoute}</p>}
      {misses && <p className="message">{text.routeMissesStops}</p>}
      {otherOrder && <p className="message">{text.routeOtherOrder}</p>}
      <div role="status">{routeProblem && !busy && <p className="message">{text.routeProblem[routeProblem.code](place)}</p>}</div>
      {onCalculate && (
        <div className="actions">
          <button type="button" className="button" disabled={busy} onClick={calculate}>
            {busy ? text.calculating : text.calculateRoute}
          </button>
        </div>
      )}
    </>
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

/** A simple preview of being on the walk. It does not navigate. */
export function WalkProgress({ walk, stopIndex, text, storyLanguage, onStep, onRead, onAbout, onStops, onEnd }) {
  const stop = walk.stops[stopIndex];
  const story = pickText(stop.story, storyLanguage);
  return (
    <>
      <div aria-live="polite">
        <p className="subtitle">{text.stopOf(stopIndex + 1, walk.stops.length)}</p>
        <h2 id="panel-title" tabIndex={-1} lang={story.language}>
          {story.text.title}
        </h2>
      </div>
      <div className="actions">
        <button type="button" className="button button-primary" onClick={() => onRead(stop.id)}>
          {text.readStop}
        </button>
      </div>
      <div className="actions">
        <button
          type="button"
          className="button"
          disabled={stopIndex === 0}
          onClick={() => onStep(-1)}
        >
          {text.previous}
        </button>
        <button
          type="button"
          className="button"
          disabled={stopIndex === walk.stops.length - 1}
          onClick={() => onStep(1)}
        >
          {text.next}
        </button>
      </div>
      <div className="actions">
        {(walk.overview || walk.area) && (
          <button type="button" className="button button-quiet" id="about-walk" onClick={onAbout}>
            {text.aboutWalk}
          </button>
        )}
        <button type="button" className="button button-quiet" id="show-stops" onClick={onStops}>
          {text.showStops}
        </button>
        <button type="button" className="button button-quiet" onClick={onEnd}>
          {text.endWalk}
        </button>
      </div>
    </>
  );
}

/**
 * `onEdit` is null for the built-in sample, and `onMark` for all made-up stops. A stop beside the walk
 * has no `number` but a `place`, such as Not in this walk, and its actions as `children`.
 */
export function StopDetail({
  stop,
  number = null,
  place = null,
  illustrative,
  text,
  language,
  storyLanguage,
  reader,
  onEdit,
  suggested,
  onMark,
  onClose,
  children,
}) {
  const story = pickText(stop.story, storyLanguage);
  const spoken = strings[story.language]; // headings in the language of the story, for its voice
  const styles = useStyles();
  return (
    <>
      <div className="panel-top">
        <span className="arch arch-selected" aria-hidden="true">
          <Pictogram category={stop.category} />
          {number !== null && <span className="arch-number">{number}</span>}
        </span>
        <div className="panel-heading">
          <h2 id="panel-title" tabIndex={-1} lang={story.language}>
            {story.text.title}
          </h2>
          <p className="subtitle">
            {number !== null ? text.stop(number) : place}, {text.category[stop.category].toLocaleLowerCase(language)}
          </p>
        </div>
        <CloseButton text={text} onClose={onClose} />
      </div>
      {!illustrative && stop.reviewStatus === 'draft' && <p className="message">{text.draftNotice}</p>}
      <OnlyIn story={story} wanted={storyLanguage} text={text} />
      <Listen
        key={`${stop.id}-${story.language}`}
        reader={reader}
        title={story.text.title}
        language={story.language}
        parts={[
          story.text.title,
          spoken.whatToLookFor,
          withoutChecks(story.text.whatToLookFor),
          spoken.whyItMatters,
          withoutChecks(story.text.whyItMatters),
        ]}
        text={text}
      />
      <Passage heading={text.whatToLookFor} body={story.text.whatToLookFor} language={story.language} text={text} styles={styles} />
      <Passage heading={text.whyItMatters} body={story.text.whyItMatters} language={story.language} text={text} />
      <Sources sources={stop.sources} text={text} />
      {onMark && <Marks stop={stop} suggested={suggested} text={text} onMark={onMark} />}
      {onEdit && (
        <div className="actions">
          <button type="button" className="button" onClick={onEdit}>
            {text.editText}
          </button>
        </div>
      )}
      {children}
    </>
  );
}

/**
 * A stop beside the open walk: one of the person's own (`mine`) or one that comes with the app (`app`).
 * `onAdd(before)` puts it in the walk and is null where the walk cannot change. `onPlan` adds a stop
 * of the app for planned walks. `onDelete` is there for a stop of the person's that no walk has.
 */
export function OtherStop({ stop, kind, walk, suggested, text, language, storyLanguage, reader, onAdd, onPlan, onMark, onDelete, onClose }) {
  const [before, setBefore] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const save = async (change) => {
    setFailed(false);
    setBusy(true);
    try {
      await change();
    } catch (error) {
      console.warn('The stop could not be saved.', error);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <StopDetail
      stop={stop}
      place={kind === 'app' ? text.fromTheApp : text.notInWalk}
      illustrative={false}
      text={text}
      language={language}
      storyLanguage={storyLanguage}
      reader={reader}
      onEdit={null}
      suggested={suggested}
      onMark={kind === 'mine' ? onMark : null}
      onClose={onClose}
    >
      {onAdd && (
        <section className="passage">
          <h3>{text.addToWalk}</h3>
          <PlaceInWalk walk={walk} text={text} storyLanguage={storyLanguage} before={before} onBefore={setBefore} />
          <div className="actions">
            <button type="button" className="button button-primary" disabled={busy} onClick={() => save(() => onAdd(before || null))}>
              {text.addToWalk}
            </button>
          </div>
        </section>
      )}
      {onPlan && (
        <section className="passage">
          <h3>{text.forPlanning}</h3>
          <p>{text.forPlanningHint}</p>
          <div className="actions">
            <button type="button" className="button" disabled={busy} onClick={() => save(onPlan)}>
              {text.addForPlanning}
            </button>
          </div>
        </section>
      )}
      {onDelete && (
        <div className="actions">
          <button type="button" className="button button-quiet" aria-expanded={deleting} onClick={() => setDeleting(!deleting)}>
            {text.deleteStop}
          </button>
        </div>
      )}
      {onDelete && deleting && (
        <div className="confirm" role="group" aria-label={text.deleteStopQuestion}>
          <p>{text.deleteStopQuestion}</p>
          <div className="actions">
            <button type="button" className="button" onClick={() => setDeleting(false)}>
              {text.keep}
            </button>
            <button type="button" className="button button-danger" disabled={busy} onClick={() => save(onDelete)}>
              {text.delete}
            </button>
          </div>
        </div>
      )}
      {failed && (
        <p className="message" role="alert">
          {text.stopSaveFailed}
        </p>
      )}
    </StopDetail>
  );
}

/** What only the person can say about a stop: its facts are checked, and it may be used in planned walks. */
function Marks({ stop, suggested, text, onMark }) {
  const [failed, setFailed] = useState(false);
  const isChecked = stop.reviewStatus === 'reviewed';
  const mark = async (marks) => {
    setFailed(false);
    try {
      await onMark(marks);
    } catch (error) {
      console.warn('The stop could not be saved.', error);
      setFailed(true);
    }
  };
  return (
    <section className="passage">
      <h3>{text.checkTitle}</h3>
      <p>{isChecked ? text.isChecked : text.checkHint}</p>
      <div className="actions">
        <button type="button" className="button" onClick={() => mark({ isChecked: !isChecked })}>
          {isChecked ? text.notChecked : text.markAsChecked}
        </button>
      </div>
      <label className="choice">
        <input type="checkbox" checked={suggested} onChange={() => mark({ suggested: !suggested })} />
        <span>{text.useInPlans}</span>
      </label>
      {failed && (
        <p className="message" role="alert">
          {text.saveFailed}
        </p>
      )}
    </section>
  );
}

/**
 * `About this walk`: the overview written for the walk, the opening of the Wikipedia article about
 * its area (`walk.area`, chosen for a planned walk), or both. Listen reads the overview, or the area
 * when there is no overview.
 */
export function Overview({ walk, text, storyLanguage, reader, onClose }) {
  const story = walk.overview && pickText(walk.overview.text, storyLanguage);
  const area = walk.area && pickText(walk.area.text, storyLanguage);
  const read = story ?? area;
  const spoken = strings[read.language];
  const title = pickText(walk.title, storyLanguage);
  const parts = story
    ? [spoken.connection, story.text.connection, spoken.styles, story.text.styles, spoken.people, story.text.people].map(withoutChecks)
    : [spoken.theArea, area.text];
  return (
    <>
      <PanelTop title={text.aboutWalk} text={text} onClose={onClose}>
        <p className="subtitle" lang={title.language}>
          {title.text}
        </p>
      </PanelTop>
      {story && <OnlyIn story={story} wanted={storyLanguage} text={text} />}
      <Listen key={`${walk.id}-${read.language}`} reader={reader} title={title.text} language={read.language} parts={parts} text={text} />
      {story && (
        <>
          <Passage heading={text.connection} body={story.text.connection} language={story.language} text={text} />
          <Passage heading={text.styles} body={story.text.styles} language={story.language} text={text} />
          <Passage heading={text.people} body={story.text.people} language={story.language} text={text} />
          <Sources sources={walk.overview.sources} text={text} />
        </>
      )}
      {area && (
        <section className="passage">
          <h3>{text.theArea}</h3>
          <p className="message">{text.draftNotice}</p>
          <AreaText area={walk.area} text={text} storyLanguage={storyLanguage} />
        </section>
      )}
    </>
  );
}

/**
 * The same stops as on the map, for anyone who prefers a list. `edit` has the functions that change
 * the walk, or is null for the built-in sample.
 */
export function StopList({ walk, text, language, storyLanguage, edit, onSelect, onLibrary, onClose }) {
  const [changing, setChanging] = useState(false);
  const [toRemove, setToRemove] = useState(null);
  const [moved, setMoved] = useState(''); // for screen readers
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);
  const last = walk.stops.length - 1;
  const canChange = edit && last > 0; // a walk keeps at least one stop
  // A removed stop stays on the map, unless it is made up: then it goes, if no other walk has it.
  const removeQuestion = walk.illustrative ? text.removeMadeUpQuestion : text.removeQuestion;

  // One change at a time, because each one starts from the saved walk.
  const save = async (change) => {
    if (busy.current) return false;
    busy.current = true;
    setFailed(false);
    try {
      await change();
      return true;
    } catch (error) {
      console.warn('The stops could not be saved.', error);
      setFailed(true);
      return false;
    } finally {
      busy.current = false;
    }
  };
  const move = async (stop, title, to, by) => {
    if (to < 0 || to > last) return;
    if (await save(() => edit.onMove(stop.id, by))) setMoved(text.movedTo(title, to + 1, walk.stops.length));
  };

  return (
    <>
      <PanelTop title={text.stopsTitle} text={text} onClose={onClose} />
      <ol className="rows">
        {walk.stops.map((stop, index) => {
          const story = pickText(stop.story, storyLanguage);
          return (
            <li key={stop.id}>
              <button type="button" className="row-main row-stop" onClick={() => onSelect(stop.id)}>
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
                  </span>
                </span>
              </button>
              {canChange && changing && (
                <div className="row-tools">
                  {/* At the ends not `disabled`, which would take the focus away. */}
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={text.moveUp(story.text.title)}
                    aria-disabled={index === 0}
                    onClick={() => move(stop, story.text.title, index - 1, -1)}
                  >
                    <MoveIcon />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={text.moveDown(story.text.title)}
                    aria-disabled={index === last}
                    onClick={() => move(stop, story.text.title, index + 1, 1)}
                  >
                    <MoveIcon down />
                  </button>
                  <button
                    type="button"
                    className="row-action"
                    aria-label={text.removeStop(story.text.title)}
                    aria-expanded={toRemove === stop.id}
                    onClick={() => setToRemove(toRemove === stop.id ? null : stop.id)}
                  >
                    {text.remove}
                  </button>
                </div>
              )}
              {canChange && changing && toRemove === stop.id && (
                <div className="confirm" role="group" aria-label={removeQuestion}>
                  <p>{removeQuestion}</p>
                  <div className="actions">
                    <button type="button" className="button" onClick={() => setToRemove(null)}>
                      {text.keep}
                    </button>
                    <button type="button" className="button button-danger" onClick={() => save(() => edit.onRemove(stop.id))}>
                      {text.remove}
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <p className="visually-hidden" aria-live="polite">
        {moved}
      </p>
      {failed && (
        <p className="message" role="alert">
          {text.saveFailed}
        </p>
      )}
      {canChange && (
        <div className="actions">
          <button type="button" className={changing ? 'button button-primary' : 'button'} onClick={() => setChanging(!changing)}>
            {changing ? text.done : text.changeList}
          </button>
        </div>
      )}
      {edit ? <AddStops walk={walk} text={text} edit={edit} /> : <SampleIsFixed text={text} onLibrary={onLibrary} />}
      {canSaveMaps && <SavedMap walk={walk} text={text} language={language} />}
    </>
  );
}

function AddStops({ walk, text, edit }) {
  const fileInput = useRef(null);
  const readChosen = (event) => {
    const [file] = event.target.files;
    if (file) edit.onFile(file);
    event.target.value = '';
  };
  if (walk.stops.length >= MOST_STOPS) return <p className="message">{text.tooManyStops(MOST_STOPS)}</p>;
  return (
    <section className="passage">
      <h3>{text.addStopsTitle}</h3>
      <input
        ref={fileInput}
        id="stops-file"
        type="file"
        accept=".json,application/json,text/plain,application/octet-stream"
        hidden
        onChange={readChosen}
      />
      <div className="actions">
        {edit.onNew && (
          <button type="button" className="button" onClick={edit.onNew}>
            {text.newStop}
          </button>
        )}
        <button type="button" className="button" onClick={() => fileInput.current.click()}>
          {text.importStops}
        </button>
      </div>
      {edit.onFromWalks && (
        <div className="actions">
          <button type="button" className="button" onClick={edit.onFromWalks}>
            {text.fromMyWalks}
          </button>
        </div>
      )}
    </section>
  );
}

function SampleIsFixed({ text, onLibrary }) {
  return (
    <section className="passage">
      <h3>{text.addStopsTitle}</h3>
      <p>{text.sampleIsFixed}</p>
      <div className="actions">
        <button type="button" className="button" onClick={onLibrary}>
          {text.myWalks}
        </button>
      </div>
    </section>
  );
}

export function PanelTop({ title, text, onClose, children }) {
  return (
    <div className="panel-top">
      <div className="panel-heading">
        <h2 id="panel-title" tabIndex={-1}>
          {title}
        </h2>
        {children}
      </div>
      <CloseButton text={text} onClose={onClose} />
    </div>
  );
}

function CloseButton({ text, onClose }) {
  return (
    <button type="button" className="icon-button" aria-label={text.close} onClick={onClose}>
      <CloseIcon />
    </button>
  );
}

/** Says so when the text is not in the language that was asked for. */
function OnlyIn({ story, wanted, text }) {
  return story.language === wanted ? null : <p className="message">{text.onlyIn[story.language]}</p>;
}

/**
 * A passage of a story. With `styles`, the first mention of each style gets a note on it; the ! signs
 * of uncertain facts are always there.
 */
function Passage({ heading, body, language, text, styles = null }) {
  const matcher = useMemo(() => styleMatcher(styles, language), [styles, language]);
  const find = matcher && ((segment) => findStyles(segment, matcher));
  return (
    <section className="passage">
      <h3>{heading}</h3>
      <p lang={language}>
        <StoryParts parts={storyParts(body, find)} text={text} storyLanguage={language} />
      </p>
    </section>
  );
}

function StoryParts({ parts, text, storyLanguage }) {
  return parts.map((part, index) =>
    part.kind === 'sign' ? (
      <Signed key={index} part={part} text={text} storyLanguage={storyLanguage} />
    ) : part.kind === 'style' ? (
      <StyleNote key={index} part={part} text={text} storyLanguage={storyLanguage} />
    ) : (
      <Fragment key={index}>{part.text}</Fragment>
    ),
  );
}

/** The interface language of `text`, for the lang of the words the app adds to a story. */
const languageOf = (text) => LANGUAGES.find((code) => strings[code] === text);

/**
 * A small round button after a word, which stays on that word's line, and the note it opens below the
 * line. A pointer resting on the button shows `title`.
 */
function NoteButton({ word, after = '', kind, label, title, text, children }) {
  const [open, setOpen] = useState(false);
  const noteId = useId();
  const language = languageOf(text);
  return (
    <>
      <span className="signed">
        {word}
        <button
          type="button"
          className={`sign sign-${kind}`}
          lang={language}
          aria-label={label}
          aria-expanded={open}
          aria-controls={noteId}
          title={title}
          onClick={() => setOpen(!open)}
        />
        {after}
      </span>
      <span id={noteId} className={`sign-note sign-note-${kind}`} role="note" lang={language} hidden={!open}>
        {children}
      </span>
    </>
  );
}

/**
 * The last word of a fact, followed by a small ! sign: only one source gives it, or sources disagree
 * about it. Its note says the issue, with the other source's value where sources disagree.
 */
function Signed({ part, text, storyLanguage }) {
  const disagree = part.sign === 'other';
  const lead = disagree ? text.signNote.other(part.several) : text.signNote.check;
  return (
    <NoteButton
      word={part.word}
      after={part.after}
      kind="warning"
      label={text.signLabel[part.sign]}
      title={disagree ? `${lead} ${part.other}` : lead}
      text={text}
    >
      {lead}
      {disagree && (
        <>
          {' '}
          <em lang={storyLanguage}>{part.other}</em>
        </>
      )}
    </NoteButton>
  );
}

/**
 * The name of a style, in italics, followed by a small ⓘ. Its note says what to look for on a building
 * of that style, from the style guide, in the language of the story.
 */
function StyleNote({ part, text, storyLanguage }) {
  const { style } = part;
  const about = style.text[storyLanguage] ?? style.text.en;
  const [head, word] = lastWord(part.text);
  return (
    <>
      <em>{head}</em>
      <NoteButton
        word={<em>{word}</em>}
        kind="info"
        label={text.styleLabel(about.title)}
        title={`${about.title}: ${withoutMarks(about.whatToLookFor)}`}
        text={text}
      >
        {style.reviewStatus === 'draft' && <span className="note-draft">{text.draft}</span>}
        <strong className="note-title" lang={storyLanguage}>
          {about.title}
        </strong>
        <span lang={storyLanguage}>
          <StoryParts parts={storyParts(about.whatToLookFor)} text={text} storyLanguage={storyLanguage} />
        </span>
        <span className="note-sources">
          {text.sources}:{' '}
          {style.sources.map((source, index) => (
            <Fragment key={source.id}>
              {index > 0 && ', '}
              <a href={source.url} target="_blank" rel="noreferrer" hrefLang={source.language} lang={source.language}>
                {source.title}
              </a>
            </Fragment>
          ))}
        </span>
      </NoteButton>
    </>
  );
}

function Sources({ sources, text }) {
  if (!sources.length) return null;
  return (
    <section className="passage">
      <h3>{text.sources}</h3>
      <ul className="sources">
        {sources.map((source) => (
          <li key={source.id}>
            <a href={source.url} target="_blank" rel="noreferrer" hrefLang={source.language} lang={source.language}>
              {source.title}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
