import { walkTotals } from '../map/walkMath.js';
import { CloseIcon, Pictogram } from './icons.jsx';

export function WalkSummary({ walk, text, language, onAbout, onStart }) {
  const totals = walkTotals(walk);
  const distance = new Intl.NumberFormat(language, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(totals.kilometers);

  return (
    <>
      <h2 id="panel-title" tabIndex={-1}>
        {walk.title[language]}
      </h2>
      <p className="subtitle">{walk.subtitle[language]}</p>
      <dl className="facts">
        <Fact label={text.distance} value={`${distance} km`} />
        <Fact label={text.walking} value={`${totals.walkingMinutes} ${text.minutes}`} />
        <Fact label={text.atStops} value={`${totals.visitMinutes} ${text.minutes}`} />
        <Fact label={text.stops} value={totals.stopCount} />
      </dl>
      <div className="actions">
        <button type="button" className="button" id="about-walk" onClick={onAbout}>
          {text.aboutWalk}
        </button>
        <button type="button" className="button button-primary" onClick={onStart}>
          {text.startWalk}
        </button>
      </div>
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
export function WalkProgress({ walk, stopIndex, text, language, onStep, onRead, onAbout, onEnd }) {
  const stop = walk.stops[stopIndex];
  return (
    <>
      <div aria-live="polite">
        <p className="subtitle">{text.stopOf(stopIndex + 1, walk.stops.length)}</p>
        <h2 id="panel-title" tabIndex={-1}>
          {stop.story[language].title}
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
        <button type="button" className="button button-quiet" onClick={onEnd}>
          {text.endWalk}
        </button>
      </div>
    </>
  );
}

export function StopDetail({ stop, number, text, language, onClose }) {
  const story = stop.story[language];
  return (
    <>
      <div className="panel-top">
        <span className="arch arch-selected" aria-hidden="true">
          <Pictogram category={stop.category} />
          <span className="arch-number">{number}</span>
        </span>
        <div className="panel-heading">
          <h2 id="panel-title" tabIndex={-1}>
            {story.title}
          </h2>
          <p className="subtitle">
            {text.stop(number)}, {text.category[stop.category].toLocaleLowerCase(language)}
          </p>
        </div>
        <CloseButton text={text} onClose={onClose} />
      </div>
      <Passage heading={text.whatToLookFor} body={story.whatToLookFor} />
      <Passage heading={text.whyItMatters} body={story.whyItMatters} />
      <Sources sources={stop.sources} text={text} />
    </>
  );
}

export function Overview({ walk, text, language, onClose }) {
  const story = walk.overview.text[language];
  return (
    <>
      <div className="panel-top">
        <div className="panel-heading">
          <h2 id="panel-title" tabIndex={-1}>
            {text.aboutWalk}
          </h2>
          <p className="subtitle">{walk.title[language]}</p>
        </div>
        <CloseButton text={text} onClose={onClose} />
      </div>
      <Passage heading={text.connection} body={story.connection} />
      <Passage heading={text.styles} body={story.styles} />
      <Passage heading={text.people} body={story.people} />
      <Sources sources={walk.overview.sources} text={text} />
    </>
  );
}

function CloseButton({ text, onClose }) {
  return (
    <button type="button" className="icon-button" aria-label={text.close} onClick={onClose}>
      <CloseIcon />
    </button>
  );
}

function Passage({ heading, body }) {
  return (
    <section className="passage">
      <h3>{heading}</h3>
      <p>{body}</p>
    </section>
  );
}

function Sources({ sources, text }) {
  return (
    <section className="passage">
      <h3>{text.sources}</h3>
      <ul className="sources">
        {sources.map((source) => (
          <li key={source.id}>
            <a href={source.url} target="_blank" rel="noreferrer" hrefLang={source.language}>
              {source.title}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
