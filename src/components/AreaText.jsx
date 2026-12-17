import { useEffect, useState } from 'react';
import { LICENCE_URL, lookUpOpening } from '../discover/wikipedia.js';
import { AREA_LICENCE } from '../formats/walk.js';
import { pickText } from '../i18n/story.js';

// The opening of a Wikipedia article about an area, copied under the article's licence. Wherever it
// shows, the credit line names the article and the licence, and says when paragraphs were left out.

/** `area` is in the shape lookUpOpening() gives and a walk's `area` stores. */
export function AreaText({ area, text, storyLanguage }) {
  const shown = pickText(area.text, storyLanguage);
  const source = area.sources.find(({ language }) => language === shown.language) ?? area.sources[0];
  return (
    <div className="area-text">
      {shown.language !== storyLanguage && <p className="message">{text.onlyIn[shown.language]}</p>}
      {shown.text.split('\n\n').map((paragraph, index) => (
        <p key={index} lang={shown.language}>
          {paragraph}
        </p>
      ))}
      <Credit source={source} shortened={area.shortened.includes(shown.language)} text={text} />
    </div>
  );
}

function Credit({ source, shortened, text }) {
  const { credit } = text;
  return (
    <p className="credit">
      {credit.before}{' '}
      <a href={source.url} target="_blank" rel="noreferrer" hrefLang={source.language} lang={source.language}>
        {source.title.replace(/^Wikipedia: /, '')}
      </a>
      {credit.after}
      {shortened && credit.shortened}. {credit.licence}{' '}
      <a href={LICENCE_URL} target="_blank" rel="noreferrer">
        {AREA_LICENCE}
      </a>
      .
    </p>
  );
}

/**
 * Asks Wikipedia for the opening of a found area, once its card is opened, and shows it. Only the
 * article's title is sent. A card opened again asks nothing (lookUpOpening() keeps what it read).
 */
export function OpeningOf({ place, text, storyLanguage }) {
  const [state, setState] = useState({ status: 'looking' }); // 'looking', 'found', 'none' or 'failed'
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setState({ status: 'looking' });
    lookUpOpening(place).then(
      (area) => current && setState(area ? { status: 'found', area } : { status: 'none' }),
      (error) => {
        console.warn('The opening could not be read.', error);
        if (current) setState({ status: 'failed' });
      },
    );
    return () => {
      current = false;
    };
  }, [place, attempt]);

  return (
    <>
      <div role="status">
        {state.status === 'looking' && <p className="subtitle">{text.looking}</p>}
        {state.status === 'none' && <p className="subtitle">{text.openingMissing}</p>}
      </div>
      <div role="alert">{state.status === 'failed' && <p className="message">{text.wikipediaUnreachable}</p>}</div>
      {state.status === 'failed' && (
        <div className="actions">
          <button type="button" className="button" onClick={() => setAttempt(attempt + 1)}>
            {text.tryAgain}
          </button>
        </div>
      )}
      {state.status === 'found' && <AreaText area={state.area} text={text} storyLanguage={storyLanguage} />}
    </>
  );
}
