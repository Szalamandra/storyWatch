import { Fragment, useId, useMemo, useRef, useState } from 'react';
import { pickText } from '../i18n/story.js';
import { LANGUAGES, strings } from '../i18n/strings.js';
import { MOST_STOPS } from '../library/walkStops.js';
import { useStopAddress, whereIs } from '../library/stopAddress.js';
import { distanceMeters, routeMissesStops, walkTotals } from '../map/walkMath.js';
import { findStyles, styleMatcher, useStyles } from '../library/styles.js';
import { useWalkDescription } from '../library/walkDescription.js';
import { storySentences } from '../speech/sentences.js';
import { lastWord, storyParts, withoutChecks, withoutMarks } from './uncertain.js';
import { AreaText } from './AreaText.jsx';
import { CloseIcon, MoveIcon, Pictogram } from './icons.jsx';
import Listen, { readAloud } from './Listen.jsx';
import PlaceInWalk from './PlaceInWalk.jsx';
import SavedMap from './SavedMap.jsx';
import { canSaveMaps } from '../map/offlineMap.js';
import WalkTag from './WalkTag.jsx';

// `language` is the language of the app, `storyLanguage` the wanted one for the stories.

/**
 * When no walk is open, such as at the first start. The map shows the stops of the app around Krisztina tér,
 * and this offers the ways to a walk. `onPlan` is null when the map or the library cannot be used.
 */
export function NoWalk({ text, onLibrary, onPlan, onPlaces }) {
  return (
    <>
      <h2 id="panel-title" tabIndex={-1}>
        {text.noWalkTitle}
      </h2>
      <p className="subtitle">{text.noWalkHint}</p>
      <div className="actions">
        <button type="button" className="button button-primary" onClick={onLibrary}>
          {text.myWalks}
        </button>
        {onPlan && (
          <button type="button" className="button" onClick={onPlan}>
            {text.planWalk}
          </button>
        )}
      </div>
      <div className="actions">
        <button type="button" className="button button-quiet" onClick={onPlaces}>
          {text.findPlace}
        </button>
      </div>
    </>
  );
}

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
        {/* A walk planned in the app has no overview, as nobody has written one: the app describes it. */}
        <button type="button" className="button" id="about-walk" onClick={onAbout}>
          {text.aboutWalk}
        </button>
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
        <button type="button" className="button button-quiet" id="about-walk" onClick={onAbout}>
          {text.aboutWalk}
        </button>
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
 * `onMark` is null for all made-up stops. A stop beside the walk has no `number`, and its actions come
 * as `children`. `position` is where the person is, only once the
 * location button was tapped; it is shown as a distance and kept nowhere.
 */
export function StopDetail({
  stop,
  number = null,
  illustrative,
  text,
  language,
  storyLanguage,
  reader,
  position = null,
  onEdit,
  suggested,
  onMark,
  onClose,
  children,
}) {
  const story = pickText(stop.story, storyLanguage);
  const spoken = strings[story.language]; // headings in the language of the story, for its voice
  const styles = useStyles();
  const { parts, passages } = readingOf(
    story.text.title,
    [
      { heading: text.whatToLookFor, spoken: spoken.whatToLookFor, body: story.text.whatToLookFor, styles },
      { heading: text.whyItMatters, spoken: spoken.whyItMatters, body: story.text.whyItMatters },
    ],
    story.language,
  );
  const listen = { title: story.text.title, language: story.language, parts, text };
  const jump = reader.reading ? (from) => readAloud(reader, listen, from) : null;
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
          <StopWhere stop={stop} position={position} text={text} language={language} />
        </div>
        <CloseButton text={text} onClose={onClose} />
      </div>
      {!illustrative && stop.reviewStatus === 'draft' && <p className="message">{text.draftNotice}</p>}
      <OnlyIn story={story} wanted={storyLanguage} text={text} />
      <Listen key={`${stop.id}-${story.language}`} reader={reader} {...listen} jumps />
      {passages.map((passage) => (
        <Passage key={passage.at} {...passage} language={story.language} text={text} onJump={jump} />
      ))}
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
 * The street and number of a stop under its title, or its place in words, or `near` a house when that is all
 * the app knows, and how far away it is once the person's position is known. A small green ? sign after it
 * says that the pin is a guess. Nothing shows while the address is looked up.
 */
function StopWhere({ stop, position, text, language }) {
  const address = useStopAddress(stop);
  const where = whereIs(address, text, language);
  const meters = position && distanceMeters([position.lng, position.lat], stop.location.coordinates);
  const away = position && text.away(distanceText(meters, language));
  if (!where && !away) return null;
  if (!where || !address.guess) return <p className="stop-where">{[where, away].filter(Boolean).join(', ')}</p>;
  const [head, word] = lastWord(where);
  const note = address.guess === 'street' ? text.guessNote.street(address.street) : text.guessNote.place;
  return (
    <p className="stop-where">
      {head}
      <NoteButton key={stop.id} word={word} after={away ? `, ${away}` : ''} kind="guess" label={text.signLabel.guess} title={note} text={text}>
        {note}
      </NoteButton>
    </p>
  );
}

/** "350 m", or from 1 km on "1.2 km". */
function distanceText(meters, language) {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(meters / 1000)} km`;
}

/**
 * A stop beside the open walk: one of the person's own (`mine`) or one that comes with the app (`app`).
 * `onAdd(before)` puts it in the walk and is null where the walk cannot change. `onPlan` adds a stop
 * of the app for planned walks. `onDelete` is there for a stop of the person's that no walk has.
 */
export function OtherStop({ stop, kind, walk, suggested, text, language, storyLanguage, reader, position, onAdd, onPlan, onMark, onDelete, onClose }) {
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
      illustrative={false}
      text={text}
      language={language}
      storyLanguage={storyLanguage}
      reader={reader}
      position={position}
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
 * `About this walk`: the overview written for the walk, or else the description of the app with the texts of
 * the areas it goes through. After it the opening of a Wikipedia article about its area, if the person chose one
 * (`walk.area`). Listen reads all that is in the language shown.
 */
export function Overview({ walk, text, storyLanguage, reader, onClose }) {
  const story = walk.overview && pickText(walk.overview.text, storyLanguage);
  const area = walk.area && pickText(walk.area.text, storyLanguage);
  // A walk nobody wrote an overview for, such as a planned one, is described by the app from its stops.
  const description = useWalkDescription(story ? null : walk, storyLanguage);
  const areas = description?.areas ?? [];
  const styles = useStyles();
  const language = story?.language ?? storyLanguage;
  const spoken = strings[language];
  const title = pickText(walk.title, storyLanguage);
  const written = story
    ? [
        { heading: text.connection, spoken: spoken.connection, body: story.text.connection },
        { heading: text.styles, spoken: spoken.styles, body: story.text.styles },
        { heading: text.people, spoken: spoken.people, body: story.text.people },
      ]
    : [{ heading: text.theWalk, spoken: spoken.theWalk, body: description?.text }, ...areaPassages(areas, language, styles)];
  const reading = readingOf(null, written, language);
  // The opening of an area article is read after the rest, in its own language.
  const parts = area && area.language === language ? [...reading.parts, spoken.theArea, area.text] : reading.parts;
  const listen = { title: title.text, language, parts, text };
  const jump = reader.reading ? (from) => readAloud(reader, listen, from) : null;
  return (
    <>
      <PanelTop title={text.aboutWalk} text={text} onClose={onClose}>
        <p className="subtitle" lang={title.language}>
          {title.text}
        </p>
      </PanelTop>
      {story && <OnlyIn story={story} wanted={storyLanguage} text={text} />}
      <Listen key={`${walk.id}-${language}`} reader={reader} {...listen} jumps />
      {reading.passages.map((passage) => (
        <Passage key={passage.at} {...passage} language={language} text={text} onJump={jump}>
          {!story && !passage.area && <p className="made-by-app">{text.madeByApp}</p>}
        </Passage>
      ))}
      <Sources sources={story ? walk.overview.sources : areaSources(areas)} text={text} />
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

/** The texts of the areas a walk goes through, as passages in the order of the walk. */
const areaPassages = (areas, language, styles) =>
  areas.map((area) => {
    const { title, history, architecture, lookOutFor } = area.text[language];
    return { area, heading: title, spoken: title, body: [history, architecture, lookOutFor], styles };
  });

/** The sources of the areas as one list. A page that several areas use is in it once. */
function areaSources(areas) {
  const byUrl = new Map(areas.flatMap(({ sources }) => sources).map((source) => [source.url, source]));
  return [...byUrl.values()].map((source) => ({ ...source, id: source.url }));
}

/** The texts of the areas and their sources, where there is no Listen: in the planner. */
export function AreaTexts({ areas, text, storyLanguage }) {
  const styles = useStyles();
  const { passages } = readingOf(null, areaPassages(areas, storyLanguage, styles), storyLanguage);
  return (
    <>
      {passages.map((passage) => (
        <Passage key={passage.area.id} {...passage} language={storyLanguage} text={text} />
      ))}
      <Sources sources={areaSources(areas)} text={text} />
    </>
  );
}

/** The same stops as on the map, for anyone who prefers a list. `edit` has the functions that change the walk. */
export function StopList({ walk, text, language, storyLanguage, edit, onSelect, onClose }) {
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
      {edit && <AddStops walk={walk} text={text} edit={edit} />}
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
 * The parts Listen reads, `title` first if there is one, then each passage's spoken heading and sentences.
 * The `body` of a passage is a text or a list of texts, its paragraphs. Each passage gets `at`, the index of its
 * heading among the parts, and its `paragraphs`, lists of { sentence, part } with the index of each sentence, so
 * a tap on one can start the voice there. The check marks are not read; the other values of disagreements are.
 */
function readingOf(title, passages, language) {
  const parts = title ? [title] : [];
  const placed = passages.map((passage) => {
    const at = parts.push(passage.spoken) - 1;
    const bodies = [passage.body].flat().filter(Boolean);
    const paragraphs = bodies.map((body) =>
      storySentences(body, language).map((sentence) => ({ sentence, part: parts.push(withoutChecks(sentence)) - 1 })),
    );
    return { ...passage, paragraphs, at };
  });
  return { parts, passages: placed };
}

/**
 * A passage of a story, sentence by sentence. With `styles`, the first mention of each style gets a note
 * on it; the ! signs of uncertain facts are always there. With `onJump`, while the voice reads, a tap on
 * the heading or a sentence moves the voice there; a tap on a sign or a link only does what it always does.
 * The text of an `area` says so while its facts are not checked.
 */
function Passage({ heading, paragraphs, at, language, text, styles = null, area = null, onJump = null, children }) {
  const matcher = useMemo(() => styleMatcher(styles, language), [styles, language]);
  const find = matcher && ((segment) => findStyles(segment, matcher));
  const seen = new Set();
  const jump = (event) => {
    if (!onJump || event.target.closest('button, a, [role="note"]')) return;
    const tapped = event.target.closest('[data-part]');
    if (tapped) onJump(Number(tapped.dataset.part));
  };
  return (
    <section className={onJump ? 'passage can-jump' : 'passage'} onClick={jump}>
      <h3 data-part={at}>{heading}</h3>
      {area?.reviewStatus === 'draft' && <p className="draft-line">{text.draftNotice}</p>}
      {children}
      {paragraphs.map((sentences, index) => (
        <p key={index} lang={language}>
          {sentences.map(({ sentence, part }) => (
            <span key={part} className="sentence" data-part={part}>
              <StoryParts parts={storyParts(sentence, find, seen)} text={text} storyLanguage={language} />
            </span>
          ))}
        </p>
      ))}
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
