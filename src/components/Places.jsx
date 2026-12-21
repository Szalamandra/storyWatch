import { useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES } from '../library/planSettings.js';
import {
  byDistance,
  entriesNear,
  entriesOnStreet,
  filterEntries,
  groupByDistrict,
  loadPlaces,
  lookUpTyped,
  matchEntries,
  placeEntries,
  roman,
  sortEntries,
  STATES,
  titleOf,
} from '../library/places.js';
import { whereIs } from '../library/stopAddress.js';
import Dialog from './Dialog.jsx';
import { Pictogram } from './icons.jsx';

const LOOK_UP_AFTER_MS = 300; // the address list is read once typing stops

/** The list with one item ticked or unticked, in the order of `all`. */
const toggled = (list, item, all) => all.filter((one) => (one === item ? !list.includes(one) : list.includes(one)));

/**
 * Every stop of the app and of the person, by district and street, with a search on top.
 * - A street name lists the stops on it and beside it; while typing, streets are suggested.
 * - An address with a house number lists the stops around it.
 * - `Filter` hides kinds of place, drafts or checked stops.
 * - `Nearest to me` orders by distance. It turns the position on, which stays in memory in App.
 */
export default function Places({ library, text, language, storyLanguage, position, locationProblem, onNearest, onOpen, onClose }) {
  const [places, setPlaces] = useState(null); // null while the list is read
  const [query, setQuery] = useState('');
  const [typed, setTyped] = useState(null); // { query, found } for the last search looked up
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [kinds, setKinds] = useState(CATEGORIES);
  const [states, setStates] = useState(STATES);
  const [nearest, setNearest] = useState(false);
  const field = useRef(null);

  useEffect(() => {
    let current = true;
    loadPlaces().then((list) => current && setPlaces(list));
    return () => {
      current = false;
    };
  }, []);

  const all = useMemo(
    () => (places ? sortEntries(placeEntries(places, library), storyLanguage) : []),
    [places, library, storyLanguage],
  );
  const entries = useMemo(() => filterEntries(all, { kinds, states }), [all, kinds, states]);
  const filtering = kinds.length < CATEGORIES.length || states.length < STATES.length;
  const search = query.trim();

  useEffect(() => {
    if (!search) return undefined;
    let current = true;
    const timer = setTimeout(() => {
      lookUpTyped(search).then((found) => current && setTyped({ query: search, found }));
    }, LOOK_UP_AFTER_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [search]);

  const found = typed?.query === search ? typed.found : null;
  const address = found?.address ?? null;
  const street = found?.street ?? null;
  const streets = found?.streets ?? [];

  const sorting = nearest && !locationProblem; // the person asked for the nearest first
  const here = sorting && position ? [position.lng, position.lat] : null;
  const near = useMemo(() => (address ? entriesNear(entries, address.coordinates) : []), [entries, address]);
  const along = useMemo(() => (street ? entriesOnStreet(entries, street) : []), [entries, street]);
  const matches = useMemo(() => {
    const above = new Set([...near, ...along].map(({ id }) => id));
    const left = matchEntries(entries, search).filter(({ id }) => !above.has(id));
    return here ? byDistance(left, here) : left;
  }, [entries, search, near, along, here]);
  const shown = search ? near.length + along.length + matches.length : entries.length;

  const pressNearest = () => {
    if (sorting) {
      setNearest(false);
    } else {
      setNearest(true);
      onNearest();
    }
  };
  const chooseStreet = (name) => {
    setQuery(name);
    field.current?.focus();
  };
  const row = (entry, meters) => (
    <PlaceRow key={entry.id} entry={entry} meters={meters} text={text} language={language} storyLanguage={storyLanguage} onOpen={onOpen} />
  );

  return (
    <Dialog title={text.places} text={text} onClose={onClose}>
      <div className="field places-search">
        <label htmlFor="places-search">{text.placesSearch}</label>
        <input
          ref={field}
          id="places-search"
          type="search"
          value={query}
          autoComplete="off"
          enterKeyHint="search"
          aria-describedby="places-hint"
          onChange={(event) => setQuery(event.target.value)}
        />
        <small id="places-hint">{text.placesHint}</small>
      </div>
      <div className="actions places-tools">
        <button type="button" className="button" onClick={pressNearest}>
          {sorting ? text.byDistrict : text.nearestToMe}
        </button>
        <button
          type="button"
          className="button"
          aria-expanded={filtersOpen}
          aria-controls="places-filters"
          onClick={() => setFiltersOpen(!filtersOpen)}
        >
          {text.filter}
          <span className="places-tools-mark" aria-hidden="true">
            {filtersOpen ? '▴' : '▾'}
          </span>
        </button>
      </div>
      {filtersOpen && (
        <div id="places-filters">
          <fieldset className="choices choice-grid">
            <legend>{text.planKinds}</legend>
            {CATEGORIES.map((category) => (
              <label key={category} className="choice">
                <input type="checkbox" checked={kinds.includes(category)} onChange={() => setKinds(toggled(kinds, category, CATEGORIES))} />
                <span>{text.category[category]}</span>
              </label>
            ))}
          </fieldset>
          <fieldset className="choices choice-grid">
            <legend>{text.placesStatus}</legend>
            {STATES.map((state) => (
              <label key={state} className="choice">
                <input type="checkbox" checked={states.includes(state)} onChange={() => setStates(toggled(states, state, STATES))} />
                <span>{text.placeStates[state]}</span>
              </label>
            ))}
          </fieldset>
        </div>
      )}
      {nearest && locationProblem && <p className="message">{text.locationMessage[locationProblem]}</p>}
      {sorting && !position && <p className="message">{text.findingYou}</p>}
      {places && !all.length && <p className="message">{text.placesUnavailable}</p>}
      <div className="places">
        {(search || filtering) && all.length > 0 && (
          <p className="places-count" aria-live="polite">
            {filtering ? text.placesShown(shown, all.length) : text.placesFound(shown)}
          </p>
        )}
        {!entries.length && all.length > 0 && <p className="message">{text.noPlaceFits}</p>}
        {search ? (
          <>
            {streets.length > 0 && (
              <section>
                <h3>{text.streets}</h3>
                <ul className="rows">
                  {streets.map((one) => (
                    <li key={one.key}>
                      <button type="button" className="row-main row-stop" onClick={() => chooseStreet(one.name)}>
                        <span className="row-text">
                          <span className="row-title" lang="hu">
                            {one.name}
                          </span>
                          {one.districts.length > 0 && (
                            <span className="row-detail">{text.districts(one.districts.map(roman))}</span>
                          )}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {street && (
              <section>
                <h3>{text.alongStreet(street.name)}</h3>
                {along.length ? (
                  <ul className="rows">{along.map((entry) => row(entry, entry.meters))}</ul>
                ) : (
                  <p className="message">{text.noStopsAlong(street.name)}</p>
                )}
              </section>
            )}
            {address && (
              <section>
                <h3>{text.aroundAddress(address.label)}</h3>
                {near.length ? (
                  <ul className="rows">{near.map((entry) => row(entry, entry.meters))}</ul>
                ) : (
                  <p className="message">{text.noStopsAround(address.label)}</p>
                )}
              </section>
            )}
            {matches.length > 0 && (
              <section>
                {(address || street || here) && <h3>{here ? text.wordsNearYou : text.withTheseWords}</h3>}
                <ul className="rows">{matches.map((entry) => row(entry, entry.meters))}</ul>
              </section>
            )}
            {!shown && !street && !address && !streets.length && entries.length > 0 && (
              <p className="message">{text.noPlaceMatches}</p>
            )}
          </>
        ) : here ? (
          <section>
            <h3>{text.nearestToYou}</h3>
            <ul className="rows">{byDistance(entries, here).map((entry) => row(entry, entry.meters))}</ul>
          </section>
        ) : (
          groupByDistrict(entries).map((group) => (
            <section key={group.key ?? 'elsewhere'}>
              <h3>{group.mine ? text.ownStops : group.district ? text.district(roman(group.district)) : text.elsewhere}</h3>
              <ul className="rows">{group.entries.map((entry) => row(entry))}</ul>
            </section>
          ))
        )}
      </div>
    </Dialog>
  );
}

function PlaceRow({ entry, meters, text, language, storyLanguage, onOpen }) {
  const title = titleOf(entry, storyLanguage);
  const where = whereIs(entry, text, language);
  const away = meters !== undefined && text.metresAway(meters);
  return (
    <li>
      <button type="button" className="row-main row-stop" onClick={() => onOpen(entry)}>
        <span className={entry.draft ? 'arch arch-other arch-draft' : 'arch arch-other'} aria-hidden="true">
          <Pictogram category={entry.category} />
        </span>
        <span className="row-text">
          <span className="row-title" lang={title.language}>
            {title.text}
          </span>
          {(where || away) && (
            <span className="row-detail">
              {where}
              {/* Only a mark: the row is a button already. The note is on the card it opens. */}
              {entry.guess && <span className="sign sign-guess" role="img" aria-label={text.signLabel.guess} />}
              {where && away && ', '}
              {away}
            </span>
          )}
        </span>
        {entry.draft && <span className="tag">{text.draft}</span>}
      </button>
    </li>
  );
}
