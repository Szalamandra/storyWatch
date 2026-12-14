import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import Header from '../components/Header.jsx';
import Settings from '../components/Settings.jsx';
import { Overview, StopDetail, WalkProgress, WalkSummary } from '../components/panels.jsx';
import demo from '../fixtures/demoWalk.json';
import { loadLanguage, saveLanguage, strings } from '../i18n/strings.js';
import MapView from '../map/MapView.jsx';
import { onBack, setSystemBars } from '../platform/android.js';
import { useAppearance } from '../theme/appearance.js';
import { initialWalkState, walkReducer } from './walkState.js';

const { walk } = demo;
const stopIds = walk.stops.map((stop) => stop.id);

/** A slow map server must not keep anyone from the stops. The map then appears when it is ready. */
const LOADING_LIMIT_MS = 5000;

export default function App() {
  const { preference, choosePreference, theme } = useAppearance();
  const [language, setLanguage] = useState(() => loadLanguage(localStorage, navigator.language));
  const [state, dispatch] = useReducer(walkReducer, initialWalkState);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [basemap, setBasemap] = useState('loading');
  const [basemapAttempt, setBasemapAttempt] = useState(0);
  const [mapAvailable, setMapAvailable] = useState(true);
  const [loading, setLoading] = useState(true);
  const sheetRef = useRef(null);

  const text = strings[language];
  const { panel, stopId, walking, stopIndex } = state;
  const highlightedStopId = stopId ?? (walking ? stopIds[stopIndex] : null);
  const schematic = mapAvailable && basemap === 'schematic';

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  // The loading page is in index.html. It shows at the start and when the map is loaded again.
  useEffect(() => {
    document.getElementById('loading').classList.toggle('is-done', !loading);
    if (!loading) return undefined;
    const limit = setTimeout(() => setLoading(false), LOADING_LIMIT_MS);
    return () => clearTimeout(limit);
  }, [loading]);

  // The loading page is dark in both themes.
  useEffect(() => setSystemBars(loading ? 'dark' : theme), [loading, theme]);

  // Focus moves into a panel when it opens and back to what opened it when it closes.
  const lastView = useRef({ panel, stopId });
  useEffect(() => {
    const last = lastView.current;
    if (panel === last.panel && stopId === last.stopId) return;
    lastView.current = { panel, stopId };

    let target = 'panel-title';
    if (panel === 'summary') target = last.stopId ? `pin-${last.stopId}` : 'about-walk';
    document.getElementById(target)?.focus({ preventScroll: true });
    sheetRef.current.scrollTop = 0;
  }, [panel, stopId]);

  useEffect(() => {
    if (panel === 'summary' || settingsOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') dispatch({ type: 'closePanel' });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [panel, settingsOpen]);

  // Back closes Settings first, then the panel. It never ends a walk.
  useEffect(
    () =>
      onBack(() => {
        const dialog = document.querySelector('dialog[open]');
        if (dialog) dialog.close();
        else if (panel !== 'summary') dispatch({ type: 'closePanel' });
        else return false;
        return true;
      }),
    [panel],
  );

  const openStop = useCallback((id) => dispatch({ type: 'openStop', stopId: id, stopIds }), []);
  const finishLoading = useCallback(() => setLoading(false), []);
  const openOverview = () => dispatch({ type: 'openOverview' });
  const closePanel = () => dispatch({ type: 'closePanel' });

  const loadStreetMap = () => {
    setLoading(true);
    setBasemapAttempt((n) => n + 1);
  };

  const chooseLanguage = (next) => {
    saveLanguage(localStorage, next);
    setLanguage(next);
  };

  return (
    <div className="app">
      <Header
        text={text}
        language={language}
        onLanguage={chooseLanguage}
        onSettings={() => setSettingsOpen(true)}
      />
      <main className="stage">
        {mapAvailable ? (
          <MapView
            walk={walk}
            theme={theme}
            text={text}
            language={language}
            highlightedStopId={highlightedStopId}
            sheetRef={sheetRef}
            basemapAttempt={basemapAttempt}
            onSelectStop={openStop}
            onBasemapChange={setBasemap}
            onReady={finishLoading}
            onUnavailable={() => {
              setMapAvailable(false);
              finishLoading();
            }}
          />
        ) : (
          <MapUnavailable text={text} language={language} onSelectStop={openStop} />
        )}
        <div className="dock">
          <div className="notice">
            <span>{schematic ? text.schematicNotice : text.demoNotice}</span>
            {schematic && (
              <button type="button" onClick={loadStreetMap}>
                {text.retry}
              </button>
            )}
          </div>
          <section ref={sheetRef} className="sheet" aria-labelledby="panel-title">
            {panel === 'stop' && (
              <StopDetail
                stop={walk.stops[stopIndex]}
                number={stopIndex + 1}
                text={text}
                language={language}
                onClose={closePanel}
              />
            )}
            {panel === 'overview' && (
              <Overview walk={walk} text={text} language={language} onClose={closePanel} />
            )}
            {panel === 'summary' && !walking && (
              <WalkSummary
                walk={walk}
                text={text}
                language={language}
                onAbout={openOverview}
                onStart={() => dispatch({ type: 'startWalk' })}
              />
            )}
            {panel === 'summary' && walking && (
              <WalkProgress
                walk={walk}
                stopIndex={stopIndex}
                text={text}
                language={language}
                onStep={(by) => dispatch({ type: 'step', by })}
                onRead={openStop}
                onAbout={openOverview}
                onEnd={() => dispatch({ type: 'endWalk' })}
              />
            )}
          </section>
        </div>
      </main>
      {settingsOpen && (
        <Settings
          text={text}
          preference={preference}
          onPreference={choosePreference}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}

function MapUnavailable({ text, language, onSelectStop }) {
  return (
    <div className="map-unavailable">
      <p>{text.mapUnavailable}</p>
      <ol>
        {walk.stops.map((stop) => (
          <li key={stop.id}>
            <button
              type="button"
              className="button"
              id={`pin-${stop.id}`}
              onClick={() => onSelectStop(stop.id)}
            >
              {stop.story[language].title}
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
