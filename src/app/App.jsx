import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import Dialog from '../components/Dialog.jsx';
import { RestorePreview } from '../components/Backup.jsx';
import Header from '../components/Header.jsx';
import Library from '../components/Library.jsx';
import LocationButton from '../components/LocationButton.jsx';
import Settings from '../components/Settings.jsx';
import { Overview, StopDetail, StopList, WalkProgress, WalkSummary } from '../components/panels.jsx';
import { loadStoryLanguage, pickText, saveStoryLanguage } from '../i18n/story.js';
import { loadLanguage, saveLanguage, strings } from '../i18n/strings.js';
import { useLibrary } from '../library/useLibrary.js';
import MapView from '../map/MapView.jsx';
import { useLocation } from '../map/useLocation.js';
import { distanceToWalk } from '../map/walkMath.js';
import { onBack, setSystemBars } from '../platform/android.js';
import { useReader } from '../speech/useReader.js';
import { useAppearance } from '../theme/appearance.js';
import { initialWalkState, walkReducer } from './walkState.js';

/** A slow map server must not keep anyone from the stops. The map then appears when it is ready. */
const LOADING_LIMIT_MS = 5000;

/** Further away than this, the map stays on the walk and says how far it is. */
const FAR_FROM_WALK_M = 3000;

/** What opened a panel, so focus can return there. */
const PANEL_OPENERS = { overview: 'about-walk', stops: 'show-stops' };

export default function App({ openedLibrary }) {
  const { preference, choosePreference, theme } = useAppearance();
  const [language, setLanguage] = useState(() => loadLanguage(localStorage, navigator.language));
  const [storyChoice, setStoryChoice] = useState(() => loadStoryLanguage(localStorage));
  const library = useLibrary(openedLibrary);
  const location = useLocation();
  const [state, dispatch] = useReducer(walkReducer, initialWalkState);
  const [dialog, setDialog] = useState(openedLibrary.lost ? 'lost' : null); // 'settings', 'library', 'lost' or null
  const [basemap, setBasemap] = useState('loading');
  const [basemapAttempt, setBasemapAttempt] = useState(0);
  const [mapAvailable, setMapAvailable] = useState(true);
  const [loading, setLoading] = useState(true);
  const sheetRef = useRef(null);

  const text = strings[language];
  const storyLanguage = storyChoice === 'same-as-ui' ? language : storyChoice;
  const { walk } = library;
  const { panel, stopId, walking, stopIndex } = state;
  const highlightedStopId = stopId ?? (walking ? walk.stops[stopIndex].id : null);
  const schematic = mapAvailable && basemap === 'schematic';
  const reader = useReader(panel === 'stop' || panel === 'overview');

  const metersAway = location.position ? distanceToWalk(walk, location.position) : 0;
  const far = metersAway > FAR_FROM_WALK_M;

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
    if (panel === 'summary') target = last.stopId ? `pin-${last.stopId}` : PANEL_OPENERS[last.panel];
    document.getElementById(target)?.focus({ preventScroll: true });
    sheetRef.current.scrollTop = 0;
  }, [panel, stopId]);

  useEffect(() => {
    if (panel === 'summary' || dialog) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') dispatch({ type: 'closePanel' });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [panel, dialog]);

  // Back closes an open window first, then the panel. It never ends a walk.
  useEffect(
    () =>
      onBack(() => {
        const open = document.querySelector('dialog[open]');
        if (open) open.close();
        else if (panel !== 'summary') dispatch({ type: 'closePanel' });
        else return false;
        return true;
      }),
    [panel],
  );

  // A selected stop takes over the map.
  const { stopFollowing } = location;
  useEffect(() => {
    if (highlightedStopId) stopFollowing();
  }, [highlightedStopId, stopFollowing]);

  const openStop = useCallback(
    (id) => dispatch({ type: 'openStop', stopId: id, stopIds: walk.stops.map((stop) => stop.id) }),
    [walk],
  );
  const finishLoading = useCallback(() => setLoading(false), []);
  const openOverview = () => dispatch({ type: 'openOverview' });
  const openStops = () => dispatch({ type: 'openStops' });
  const closePanel = () => dispatch({ type: 'closePanel' });

  const loadStreetMap = () => {
    setLoading(true);
    setBasemapAttempt((n) => n + 1);
  };

  const chooseLanguage = (next) => {
    saveLanguage(localStorage, next);
    setLanguage(next);
  };
  const chooseStoryLanguage = (next) => {
    saveStoryLanguage(localStorage, next);
    setStoryChoice(next);
  };

  // Both end with another walk on the map, from its beginning.
  const openWalk = async (id) => {
    await library.openWalk(id);
    dispatch({ type: 'changeWalk' });
    setDialog(null);
  };
  const saveImport = async (plan) => {
    await library.saveImport(plan);
    dispatch({ type: 'changeWalk' });
    setDialog(null);
  };

  const restore = async (backup) => {
    reader.stop(); // The voice belongs to the phone and would go on while the app starts again.
    await library.restore(backup);
  };

  let locationMessage = location.problem && text.locationMessage[location.problem];
  if (far && !locationMessage) {
    const kilometers = new Intl.NumberFormat(language).format(Math.round(metersAway / 1000));
    locationMessage = text.locationMessage.far(kilometers);
  }

  return (
    <div className="app">
      <Header
        text={text}
        language={language}
        onLanguage={chooseLanguage}
        onSettings={() => setDialog('settings')}
      />
      <main className="stage">
        {mapAvailable ? (
          <MapView
            walk={walk}
            theme={theme}
            text={text}
            storyLanguage={storyLanguage}
            highlightedStopId={highlightedStopId}
            position={location.position}
            follow={location.mode === 'following' && !far}
            sheetRef={sheetRef}
            basemapAttempt={basemapAttempt}
            onSelectStop={openStop}
            onUserMove={stopFollowing}
            onBasemapChange={setBasemap}
            onReady={finishLoading}
            onUnavailable={() => {
              setMapAvailable(false);
              finishLoading();
            }}
          />
        ) : (
          <MapUnavailable walk={walk} text={text} storyLanguage={storyLanguage} onSelectStop={openStop} />
        )}
        <div className="dock">
          <div className="dock-top">
            <div className="notices" aria-live="polite">
              {(schematic || walk.illustrative) && (
                <div className="notice">
                  <span>{schematic ? text.schematicNotice : text.demoNotice}</span>
                  {schematic && (
                    <button type="button" onClick={loadStreetMap}>
                      {text.retry}
                    </button>
                  )}
                </div>
              )}
              {locationMessage && (
                <div className="notice">
                  <span>{locationMessage}</span>
                  {location.problem && (
                    <button type="button" onClick={location.dismiss}>
                      {text.dismiss}
                    </button>
                  )}
                </div>
              )}
            </div>
            {mapAvailable && <LocationButton mode={location.mode} text={text} onPress={location.press} />}
          </div>
          <section ref={sheetRef} className="sheet" aria-labelledby="panel-title">
            {panel === 'stop' && (
              <StopDetail
                stop={walk.stops[stopIndex]}
                number={stopIndex + 1}
                illustrative={walk.illustrative}
                text={text}
                language={language}
                storyLanguage={storyLanguage}
                reader={reader}
                onClose={closePanel}
              />
            )}
            {panel === 'overview' && (
              <Overview walk={walk} text={text} storyLanguage={storyLanguage} reader={reader} onClose={closePanel} />
            )}
            {panel === 'stops' && (
              <StopList
                walk={walk}
                text={text}
                storyLanguage={storyLanguage}
                onSelect={openStop}
                onClose={closePanel}
              />
            )}
            {panel === 'summary' && !walking && (
              <WalkSummary
                walk={walk}
                text={text}
                language={language}
                storyLanguage={storyLanguage}
                onAbout={openOverview}
                onStart={() => dispatch({ type: 'startWalk' })}
                onStops={openStops}
                onLibrary={() => setDialog('library')}
              />
            )}
            {panel === 'summary' && walking && (
              <WalkProgress
                walk={walk}
                stopIndex={stopIndex}
                text={text}
                storyLanguage={storyLanguage}
                onStep={(by) => dispatch({ type: 'step', by })}
                onRead={openStop}
                onAbout={openOverview}
                onStops={openStops}
                onEnd={() => dispatch({ type: 'endWalk' })}
              />
            )}
          </section>
        </div>
      </main>
      {dialog === 'settings' && (
        <Settings
          text={text}
          preference={preference}
          onPreference={choosePreference}
          storyChoice={storyChoice}
          onStoryChoice={chooseStoryLanguage}
          language={language}
          storyLanguage={storyLanguage}
          library={library}
          onRestore={restore}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'lost' && !loading && (
        <Dialog title={text.lostTitle} text={text} onClose={() => setDialog(null)}>
          <p className="subtitle">{text.lostHint}</p>
          <RestorePreview
            backup={library.lost}
            library={library}
            text={text}
            language={language}
            storyLanguage={storyLanguage}
            replaceLabel={text.bringBack}
            onReplace={restore}
            cancelLabel={text.notNow}
            onCancel={() => setDialog(null)}
          />
        </Dialog>
      )}
      {dialog === 'library' && (
        <Library
          library={library}
          text={text}
          storyLanguage={storyLanguage}
          onOpen={openWalk}
          onSave={saveImport}
          onDelete={library.deleteWalk}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}

function MapUnavailable({ walk, text, storyLanguage, onSelectStop }) {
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
              {pickText(stop.story, storyLanguage).text.title}
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
