import { useEffect, useMemo, useState } from 'react';
import {
  entriesNear,
  findTypedAddress,
  groupByDistrict,
  loadPlaces,
  matchEntries,
  placeEntries,
  roman,
  sortEntries,
  titleOf,
} from '../library/places.js';
import Dialog from './Dialog.jsx';
import { Pictogram } from './icons.jsx';

const LOOK_UP_AFTER_MS = 300; // an address is looked up once typing stops

/**
 * Every stop of the app and of the person, by district and street, with a search on top. An address
 * with a house number is looked up in the address list of the app, and the stops around it are listed.
 */
export default function Places({ library, text, storyLanguage, onOpen, onClose }) {
  const [places, setPlaces] = useState(null); // null while the list is read
  const [query, setQuery] = useState('');
  const [typed, setTyped] = useState(null); // { query, found } for the last address looked up

  useEffect(() => {
    let current = true;
    loadPlaces().then((list) => current && setPlaces(list));
    return () => {
      current = false;
    };
  }, []);

  const entries = useMemo(
    () => (places ? sortEntries(placeEntries(places, library), storyLanguage) : []),
    [places, library, storyLanguage],
  );
  const search = query.trim();

  useEffect(() => {
    if (!search) return undefined;
    let current = true;
    const timer = setTimeout(() => {
      findTypedAddress(search).then((found) => current && setTyped({ query: search, found }));
    }, LOOK_UP_AFTER_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [search]);

  const address = typed?.query === search ? typed.found : null;
  const matches = useMemo(() => matchEntries(entries, search), [entries, search]);
  const near = useMemo(() => (address ? entriesNear(entries, address.coordinates) : []), [entries, address]);
  const shown = new Set([...near, ...matches].map(({ id }) => id)).size;
  const row = (entry, meters) => (
    <PlaceRow key={entry.id} entry={entry} meters={meters} text={text} storyLanguage={storyLanguage} onOpen={onOpen} />
  );

  return (
    <Dialog title={text.places} text={text} onClose={onClose}>
      <div className="field places-search">
        <label htmlFor="places-search">{text.placesSearch}</label>
        <input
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
      {places && !entries.length && <p className="message">{text.placesUnavailable}</p>}
      {search ? (
        <div className="places">
          <p className="places-count" aria-live="polite">
            {text.placesFound(shown)}
          </p>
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
              {address && <h3>{text.withTheseWords}</h3>}
              <ul className="rows">{matches.map((entry) => row(entry))}</ul>
            </section>
          )}
          {!matches.length && !address && <p className="message">{text.noPlaceMatches}</p>}
        </div>
      ) : (
        <div className="places">
          {groupByDistrict(entries).map((group) => (
            <section key={group.key ?? 'elsewhere'}>
              <h3>{group.mine ? text.ownStops : group.district ? text.district(roman(group.district)) : text.elsewhere}</h3>
              <ul className="rows">{group.entries.map((entry) => row(entry))}</ul>
            </section>
          ))}
        </div>
      )}
    </Dialog>
  );
}

function PlaceRow({ entry, meters, text, storyLanguage, onOpen }) {
  const title = titleOf(entry, storyLanguage);
  const address = entry.street ? `${entry.street} ${entry.number}` : null;
  const details = [address && (entry.near ? text.nearAddress(address) : address), meters !== undefined && text.metresAway(meters)];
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
          {details.some(Boolean) && <span className="row-detail">{details.filter(Boolean).join(', ')}</span>}
        </span>
        {entry.draft && <span className="tag">{text.draft}</span>}
      </button>
    </li>
  );
}
