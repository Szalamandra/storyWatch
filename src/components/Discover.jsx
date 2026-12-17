import { useState } from 'react';
import { detailsText, foundStopContent, RADII } from '../discover/wikipedia.js';
import { check, stopContent } from '../formats/walk.js';
import { pickText } from '../i18n/story.js';
import { LANGUAGES } from '../i18n/strings.js';
import { newStop } from '../library/walkStops.js';
import { OpeningOf } from './AreaText.jsx';
import { ProblemList } from './Import.jsx';
import { emptyStop } from './NewStop.jsx';
import { PanelTop } from './panels.jsx';
import StoryFields, { Field } from './StoryFields.jsx';
import { FoundMark } from './StopPin.jsx';

// Discover: places that have a Wikipedia article, around a point chosen on the map. Each found place
// is { id, wikidata, coordinates, titles, urls, descriptions, isArea, meters, known } (src/discover/wikipedia.js).
// Articles about a whole area are listed apart: they are not stops, and have no pin.

/** 320 → '320 m', 1000 → '1 km', in the number style of the language. */
export function distanceText(meters, language) {
  if (meters < 1000) return `${meters} m`;
  return `${new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(meters / 1000)} km`;
}

const nameOf = (place, storyLanguage) => pickText(place.titles, storyLanguage);

/** The form of a stop made from a found place: the title of its article, and the rest to write. */
export const foundStopDraft = (place, storyLanguage) => ({
  ...emptyStop(storyLanguage),
  title: nameOf(place, storyLanguage).text,
  suggested: false, // ticked only by the person
  placeId: place.id,
});

/**
 * The list. `search` is { radius, places, reach, missing, problem }: places is null while Wikipedia is
 * asked; reach and missing are what lookAround() says about the answer.
 */
export function DiscoverResults({ search, found, text, language, storyLanguage, onRadius, onOpen, onRetry, onElsewhere, onClose }) {
  const radius = distanceText(search.radius, language);
  const places = found.filter(({ isArea }) => !isArea);
  const areas = found.filter(({ isArea }) => isArea);
  const known = places.filter(({ known: { have, maybe } }) => have || maybe).length;
  let status = text.looking;
  if (search.problem) status = '';
  else if (search.places) status = places.length ? text.foundCount(places.length, radius, known) : text.nothingFound(radius);
  const row = (place) => <FoundRow key={place.id} place={place} text={text} language={language} storyLanguage={storyLanguage} onOpen={onOpen} />;

  return (
    <>
      <PanelTop title={text.foundTitle} text={text} onClose={onClose} />
      <Field id="discover-radius" label={text.distanceFromPoint}>
        <select id="discover-radius" value={search.radius} onChange={(event) => onRadius(Number(event.target.value))}>
          {RADII.map((meters) => (
            <option key={meters} value={meters}>
              {distanceText(meters, language)}
            </option>
          ))}
        </select>
      </Field>
      <div role="status">{status && <p className="subtitle">{status}</p>}</div>
      {search.places && search.reach < search.radius && (
        <p className="message">{text.onlyNearest(distanceText(Math.floor(search.reach / 10) * 10, language))}</p>
      )}
      <div role="alert">
        {search.problem && <p className="message">{text.wikipediaUnreachable}</p>}
        {search.missing?.map((code) => (
          <p key={code} className="message">
            {text.wikipediaMissing[code]}
          </p>
        ))}
      </div>
      <div className="actions">
        <button type="button" className="button" onClick={onElsewhere}>
          {text.lookElsewhere}
        </button>
        {(search.problem || search.missing?.length > 0) && (
          <button type="button" className="button button-primary" onClick={onRetry}>
            {text.tryAgain}
          </button>
        )}
      </div>
      {places.length > 0 && <ul className="rows">{places.map(row)}</ul>}
      {areas.length > 0 && (
        <section className="passage">
          <h3>{text.areasAround}</h3>
          <p className="subtitle">{text.areasHint}</p>
          <ul className="rows">{areas.map(row)}</ul>
        </section>
      )}
    </>
  );
}

/** A row of the list. A place has the mark of its pin and what the person already has; an area has neither. */
function FoundRow({ place, text, language, storyLanguage, onOpen }) {
  const name = nameOf(place, storyLanguage);
  const description = pickText(place.descriptions, storyLanguage);
  const title = (
    <span className="row-title" lang={name.language}>
      {name.text}
    </span>
  );
  const detail = (
    <span className="row-detail">
      {description.text && (
        <>
          <span lang={description.language}>{description.text}</span>,{' '}
        </>
      )}
      {distanceText(place.meters, language)}
      {place.known.have && (
        <>
          , <strong>{text.youHaveIt}</strong>
        </>
      )}
      {place.known.maybe && (
        <>
          , <strong>{text.maybeAStop}</strong>
        </>
      )}
    </span>
  );
  return (
    <li>
      <button type="button" id={`found-row-${place.id}`} className={place.isArea ? 'row-main row-area' : 'row-main row-stop'} onClick={() => onOpen(place.id)}>
        {place.isArea ? (
          <>
            {title}
            {detail}
          </>
        ) : (
          <>
            <FoundMark />
            <span>
              {title}
              {detail}
            </span>
          </>
        )}
      </button>
    </li>
  );
}

/**
 * One found place: its names, what Wikipedia says it is, its articles. `onMakeStop` is null when the
 * library cannot be saved to. The description is shown, never stored. An area is no stop: its card
 * shows the opening of its article instead.
 */
export function FoundPlace({ place, text, language, storyLanguage, onMakeStop, onClose }) {
  const [copy, setCopy] = useState(null); // null, 'copied' or 'failed'
  const name = nameOf(place, storyLanguage);
  const otherName = LANGUAGES.find((code) => code !== name.language && place.titles[code]);
  const description = pickText(place.descriptions, storyLanguage);
  const { have, maybe } = place.known;

  const copyDetails = async () => {
    try {
      await navigator.clipboard.writeText(detailsText(place));
      setCopy('copied');
    } catch (error) {
      console.warn('The details could not be copied.', error);
      setCopy('failed');
    }
  };

  return (
    <>
      <PanelTop title={<span lang={name.language}>{name.text}</span>} text={text} onClose={onClose}>
        {otherName && (
          <p className="subtitle" lang={otherName}>
            {place.titles[otherName]}
          </p>
        )}
      </PanelTop>
      {description.text && (
        <p className="subtitle" lang={description.language}>
          {description.text}
        </p>
      )}
      <p className="subtitle">{text.fromPoint(distanceText(place.meters, language))}</p>
      {have && <p className="message">{text.youHaveStop(pickText(have.title, storyLanguage).text)}</p>}
      {maybe && <p className="message">{text.maybeStop(pickText(maybe.title, storyLanguage).text)}</p>}
      {place.isArea && (
        <section className="passage">
          <h3>{text.theArea}</h3>
          <OpeningOf place={place} text={text} storyLanguage={storyLanguage} />
        </section>
      )}
      <section className="passage">
        <h3>{text.onWikipedia}</h3>
        <ul className="sources">
          {LANGUAGES.filter((code) => place.urls[code]).map((code) => (
            <li key={code}>
              <a href={place.urls[code]} target="_blank" rel="noreferrer" hrefLang={code}>
                {text.articleIn[code]}
              </a>
            </li>
          ))}
        </ul>
      </section>
      <div className="actions actions-wrap">
        <button type="button" className="button" onClick={copyDetails}>
          {text.copyDetails}
        </button>
        {onMakeStop && !have && !place.isArea && (
          <button type="button" className="button button-primary" onClick={onMakeStop}>
            {text.makeStop}
          </button>
        )}
      </div>
      <div role="status">{copy === 'copied' && <p className="message">{text.copied}</p>}</div>
      {copy === 'failed' && (
        <>
          <p className="message">{text.copyFailed}</p>
          <p className="details-text">{detailsText(place)}</p>
        </>
      )}
    </>
  );
}

/**
 * The stop made from a found place. The person writes the texts; the place, the Wikidata ID and the
 * articles as sources of the title come from Wikipedia. `draft` is kept by the app, so Back loses no text.
 */
export function FoundStop({ place, draft, onDraft, text, onSave, onCancel }) {
  const [problems, setProblems] = useState([]);
  const [state, setState] = useState('ready'); // 'ready', 'saving' or 'failed'
  const change = (changes) => onDraft({ ...draft, ...changes });
  const field = (name) => ({
    id: `found-stop-${name}`,
    value: draft[name],
    onChange: (event) => change({ [name]: event.target.value }),
  });
  // An untouched title follows the language, to the article in it where there is one.
  const changeLanguage = (language) =>
    change({
      language,
      ...(draft.title === nameOf(place, draft.language).text && { title: nameOf(place, language).text }),
    });

  const save = async (event) => {
    event.preventDefault();
    const { value, problems: found } = check(stopContent, foundStopContent(place, draft, new Date()));
    setProblems(found);
    if (!value) return;
    setState('saving');
    try {
      await onSave({ ...newStop(value).record, suggested: draft.suggested });
    } catch (error) {
      console.warn('The stop could not be saved.', error);
      setState('failed');
    }
  };

  return (
    <form onSubmit={save} noValidate>
      <PanelTop title={text.newStop} text={text} onClose={onCancel}>
        <p className="subtitle">{text.foundStopHint}</p>
      </PanelTop>
      <StoryFields id="found-stop" language={draft.language} texts={draft} text={text} onChange={change} />
      <Field id="found-stop-language" label={text.writtenIn}>
        <select {...field('language')} onChange={(event) => changeLanguage(event.target.value)}>
          {LANGUAGES.map((code) => (
            <option key={code} value={code}>
              {text.languageName[code]}
            </option>
          ))}
        </select>
      </Field>
      <Field id="found-stop-category" label={text.kindOfPlace}>
        <select {...field('category')}>
          {Object.entries(text.category).map(([name, label]) => (
            <option key={name} value={name}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      <Field id="found-stop-visitMinutes" label={text.minutesHere}>
        <input type="number" inputMode="numeric" min={0} max={600} {...field('visitMinutes')} />
      </Field>
      <label className="choice">
        <input type="checkbox" checked={draft.suggested} onChange={() => change({ suggested: !draft.suggested })} />
        <span>{text.useInPlans}</span>
      </label>
      <div role="alert">
        {problems.length > 0 && <ProblemList problems={problems} text={text} />}
        {state === 'failed' && <p className="message">{text.stopSaveFailed}</p>}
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
