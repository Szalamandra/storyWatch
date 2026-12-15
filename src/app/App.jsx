import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { RestorePreview } from '../components/Backup.jsx';
import ChooseStops, { readStopsFile } from '../components/ChooseStops.jsx';
import Dialog from '../components/Dialog.jsx';
import EditStop, { editableStory } from '../components/EditStop.jsx';
import Header from '../components/Header.jsx';
import Library from '../components/Library.jsx';
import LocationButton from '../components/LocationButton.jsx';
import { ChoosePlace, emptyStop, NewStop } from '../components/NewStop.jsx';
import { budgetOf, emptyPlan, PlanWalk } from '../components/PlanWalk.jsx';
import { PlannedWalk } from '../components/PlannedWalk.jsx';
import Settings from '../components/Settings.jsx';
import { Overview, StopDetail, StopList, WalkProgress, WalkSummary } from '../components/panels.jsx';
import { loadStoryLanguage, pickText, saveStoryLanguage } from '../i18n/story.js';
import { loadLanguage, saveLanguage, strings } from '../i18n/strings.js';
import { planSavePlanned, showPlanned } from '../library/plannedWalk.js';
import { useLibrary } from '../library/useLibrary.js';
import { planAddStops, planEditStop, planMarkStop, planMoveStop, planRemoveStop, stopsFromLibrary } from '../library/walkStops.js';
import MapView from '../map/MapView.jsx';
import { useLocation } from '../map/useLocation.js';
import { removeMap } from '../map/offlineMap.js';
import { distanceToWalk } from '../map/walkMath.js';
import { onBack, setSystemBars } from '../platform/android.js';
import { askPlan, askRoute } from '../routing/router.js';
import { withRoute } from '../routing/withRoute.js';
import { useReader } from '../speech/useReader.js';
import { useAppearance } from '../theme/appearance.js';
import { initialWalkState, walkReducer } from './walkState.js';

/** A slow map server must not keep anyone from the stops. The map then appears when it is ready. */
const LOADING_LIMIT_MS = 5000;

/** Further away than this, the map stays on the walk and says how far it is. */
const FAR_FROM_WALK_M = 3000;

/** What opened a panel, so focus can return there. */
const PANEL_OPENERS = { overview: 'about-walk', stops: 'show-stops' };

const NO_PLACE_YET = {};

export default function App({ openedLibrary }) {
  const { preference, choosePreference, theme } = useAppearance();
  const [language, setLanguage] = useState(() => loadLanguage(localStorage, navigator.language));
  const [storyChoice, setStoryChoice] = useState(() => loadStoryLanguage(localStorage));
  const library = useLibrary(openedLibrary);
  const location = useLocation();
  const [state, dispatch] = useReducer(walkReducer, initialWalkState);
  const [dialog, setDialog] = useState(openedLibrary.lost ? 'lost' : null); // 'settings', 'library', 'stops', 'lost' or null
  const [stopsFile, setStopsFile] = useState(null); // what readStopsFile() returned
  const [savedDraft, setStopDraft] = useState(null); // a new stop that is not saved yet
  const [savedEdit, setEditDraft] = useState(null); // changed texts of a stop that are not saved yet
  const [planDraft, setPlanDraft] = useState(emptyPlan); // the form of the planner
  const [planResult, setPlanResult] = useState(null); // { walk, budget, leftOut, candidates }, not saved yet
  const [planBusy, setPlanBusy] = useState(false);
  const [planProblem, setPlanProblem] = useState(null);
  const [savedProblem, setRouteProblem] = useState(null); // why the walk has no calculated route
  const [basemap, setBasemap] = useState('loading');
  const [basemapAttempt, setBasemapAttempt] = useState(0);
  const [mapAvailable, setMapAvailable] = useState(true);
  const [loading, setLoading] = useState(true);
  const sheetRef = useRef(null);
  const placeRef = useRef(null); // returns the coordinates under the pin for a new stop

  const text = strings[language];
  const storyLanguage = storyChoice === 'same-as-ui' ? language : storyChoice;
  const { walk } = library;
  const stopDraft = savedDraft?.walkId === walk.id ? savedDraft : null;
  const routeProblem = savedProblem?.walkId === walk.id ? savedProblem : null;
  const { panel, stopId, walking } = state;
  const editDraft = savedEdit?.walkId === walk.id && savedEdit.stopId === stopId ? savedEdit.texts : null;
  // Removing the last stop shortens the walk a moment before the state follows.
  const stopIndex = Math.min(state.stopIndex, walk.stops.length - 1);
  const planned = panel === 'planned' ? planResult?.walk : null;
  const highlightedStopId = planned ? null : (stopId ?? (walking ? walk.stops[stopIndex].id : null));
  const choosingStart = useMemo(() => (planDraft.start ? { coordinates: planDraft.start } : NO_PLACE_YET), [planDraft.start]);
  let choosingPlace = null;
  if (panel === 'place') choosingPlace = stopDraft ?? NO_PLACE_YET;
  if (panel === 'planPlace') choosingPlace = choosingStart;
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
  // Every change of the stops also gets the route that fits them. Without one, the rest is saved.
  const saveWithRoute = async (plan) => {
    const { plan: complete, problem } = await withRoute(plan, library.data, askRoute);
    await library.saveImport(complete);
    setRouteProblem(problem && { ...problem, walkId: plan.walk.id });
  };
  const calculateRoute = () =>
    saveWithRoute({
      walk: library.data.walks.find(({ id }) => id === walk.id),
      stops: [],
      removedStopIds: [],
      stopsChanged: true,
    });
  const saveImport = async (plan) => {
    await saveWithRoute(plan);
    setEditDraft(null); // the import may have brought new texts
    dispatch({ type: 'changeWalk' });
    setDialog(null);
  };

  const changeStops = async (plan) => {
    const currentId = walk.stops[stopIndex].id;
    await saveWithRoute(plan);
    const at = plan.walk.stopIds.indexOf(currentId);
    const { stopIds } = plan.walk;
    dispatch({ type: 'stopsChanged', stopIds, stopIndex: at < 0 ? Math.min(stopIndex, stopIds.length - 1) : at });
  };
  const addStops = async (chosen, before, options) => {
    await changeStops(planAddStops(library.data, walk.id, chosen, before, options));
    setDialog(null);
  };
  const editStops = !library.isSample && {
    onNew: mapAvailable ? () => dispatch({ type: 'openPlace' }) : null,
    onFile: async (file) => {
      setStopsFile(await readStopsFile(file, walk));
      setDialog('stops');
    },
    onFromWalks: stopsFromLibrary(library.data, walk.id).length
      ? () => {
          setStopsFile(null);
          setDialog('stops');
        }
      : null,
    onMove: (id, by) => changeStops(planMoveStop(library.data, walk.id, id, by)),
    onRemove: (id) => changeStops(planRemoveStop(library.data, walk.id, id)),
  };
  const saveTexts = async (story) => {
    await library.saveImport(planEditStop(library.data, walk.id, stopId, story));
    setEditDraft(null);
    openStop(stopId);
  };
  const markStop = (marks) => library.saveImport(planMarkStop(library.data, walk.id, stopId, marks));
  const choosePlace = () => {
    const draft = stopDraft ?? { ...emptyStop(storyLanguage), walkId: walk.id };
    setStopDraft({ ...draft, coordinates: placeRef.current() });
    dispatch({ type: 'openNewStop' });
  };

  /** With `chosenIds` exactly these stops are put in order, for `Leave out` and `Add anyway`. */
  const findWalk = async (candidates, chosenIds) => {
    setPlanBusy(true);
    setPlanProblem(null);
    const budget = budgetOf(planDraft.budget);
    try {
      const found = await askPlan({
        start: planDraft.start,
        stops: candidates.map(({ id, location, visitMinutes }) => ({ id, coordinates: location.coordinates, visitMinutes })),
        budget,
        loop: planDraft.loop,
        avoidSteps: planDraft.avoidSteps,
        chosenIds,
      });
      if (found.problem) setPlanProblem(found.problem);
      else if (!found.stopIds.length) setPlanProblem('nothingFits');
      else if (!found.route) setPlanProblem('failed');
      else {
        setPlanResult({ walk: showPlanned(library.data, planDraft, found), budget, leftOut: found.leftOut, candidates });
        dispatch({ type: 'openPlanned' });
      }
    } catch (error) {
      console.warn('No walk could be planned.', error);
      setPlanProblem('failed');
    } finally {
      setPlanBusy(false);
    }
  };
  const savePlanned = async (title) => {
    await library.saveImport(planSavePlanned(planResult.walk, title));
    setPlanResult(null);
    setPlanDraft(emptyPlan());
    dispatch({ type: 'changeWalk' });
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
            walk={planned ?? walk}
            theme={theme}
            text={text}
            storyLanguage={storyLanguage}
            highlightedStopId={highlightedStopId}
            position={location.position}
            follow={location.mode === 'following' && (!far || Boolean(choosingPlace))}
            choosingPlace={choosingPlace}
            placeRef={placeRef}
            sheetRef={sheetRef}
            basemapAttempt={basemapAttempt}
            onSelectStop={planned ? (id) => document.getElementById(`planned-${id}`)?.focus() : openStop}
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
        <div className={['newStop', 'editStop', 'plan'].includes(panel) ? 'dock dock-form' : 'dock'}>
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
                onEdit={library.isSample ? null : () => dispatch({ type: 'openEdit' })}
                suggested={library.data.stops.find(({ id }) => id === stopId)?.suggested ?? false}
                onMark={library.isSample || walk.illustrative ? null : markStop}
                onClose={closePanel}
              />
            )}
            {panel === 'editStop' && (
              <EditStop
                draft={editDraft ?? editableStory(walk.stops[stopIndex].story)}
                onDraft={(texts) => setEditDraft({ walkId: walk.id, stopId, texts })}
                original={library.data.stops.find(({ id }) => id === stopId).base.story}
                alsoIn={library.data.walks
                  .filter(({ id, stopIds }) => id !== walk.id && stopIds.includes(stopId))
                  .map(({ title }) => title)}
                text={text}
                storyLanguage={storyLanguage}
                onSave={saveTexts}
                onCancel={() => {
                  setEditDraft(null);
                  closePanel();
                }}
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
                language={language}
                storyLanguage={storyLanguage}
                edit={editStops}
                onSelect={openStop}
                onLibrary={() => setDialog('library')}
                onClose={closePanel}
              />
            )}
            {panel === 'place' && <ChoosePlace text={text} onChoose={choosePlace} onCancel={closePanel} />}
            {panel === 'newStop' && stopDraft && (
              <NewStop
                draft={stopDraft}
                onDraft={setStopDraft}
                walk={walk}
                text={text}
                storyLanguage={storyLanguage}
                onMovePin={() => dispatch({ type: 'openPlace' })}
                onSave={async (chosen, before) => {
                  await addStops(chosen, before);
                  setStopDraft(null);
                }}
                onCancel={closePanel}
              />
            )}
            {panel === 'plan' && (
              <PlanWalk
                draft={planDraft}
                onDraft={setPlanDraft}
                library={library.data}
                text={text}
                language={language}
                busy={planBusy}
                problem={planProblem}
                onChooseStart={() => dispatch({ type: 'openPlanPlace' })}
                onFind={(candidates) => findWalk(candidates)}
                onClose={() => dispatch({ type: 'endWalk' })}
              />
            )}
            {panel === 'planPlace' && (
              <ChoosePlace
                text={{ ...text, placeTitle: text.startTitle, placeHint: text.startHint }}
                onChoose={() => {
                  setPlanDraft({ ...planDraft, start: placeRef.current() });
                  setPlanProblem(null);
                  closePanel();
                }}
                onCancel={closePanel}
              />
            )}
            {planned && (
              <PlannedWalk
                walk={planned}
                result={planResult}
                candidates={planResult.candidates}
                text={text}
                language={language}
                storyLanguage={storyLanguage}
                busy={planBusy}
                problem={planProblem}
                onChange={(ids) => findWalk(planResult.candidates, ids)}
                onSave={savePlanned}
                onBack={closePanel}
                onClose={closePanel}
              />
            )}
            {panel === 'summary' && !walking && (
              <WalkSummary
                walk={walk}
                text={text}
                language={language}
                storyLanguage={storyLanguage}
                routeProblem={routeProblem}
                onCalculate={library.isSample ? null : calculateRoute}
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
      {dialog === 'stops' && (
        <ChooseStops
          key={stopsFile ? 'file' : 'walks'}
          fromFile={stopsFile}
          library={library.data}
          walk={walk}
          text={text}
          storyLanguage={storyLanguage}
          onAdd={addStops}
          onChooseAnother={() => document.getElementById('stops-file').click()}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'library' && (
        <Library
          library={library}
          text={text}
          storyLanguage={storyLanguage}
          onOpen={openWalk}
          onSave={saveImport}
          onDelete={async (id) => {
            await library.deleteWalk(id);
            await removeMap(id);
          }}
          onPlan={
            mapAvailable
              ? () => {
                  setDialog(null);
                  dispatch({ type: 'openPlan' });
                }
              : null
          }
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
