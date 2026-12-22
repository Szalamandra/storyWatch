import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { RestorePreview } from '../components/Backup.jsx';
import ChooseStops, { readStopsFile } from '../components/ChooseStops.jsx';
import Dialog from '../components/Dialog.jsx';
import { DiscoverResults, FoundPlace, foundStopDraft, FoundStop } from '../components/Discover.jsx';
import EditStop, { editableStory } from '../components/EditStop.jsx';
import Header from '../components/Header.jsx';
import Library from '../components/Library.jsx';
import LocationButton from '../components/LocationButton.jsx';
import { ChoosePlace, emptyStop, NewStop } from '../components/NewStop.jsx';
import Places from '../components/Places.jsx';
import { PlanWalk } from '../components/PlanWalk.jsx';
import { PlannedWalk } from '../components/PlannedWalk.jsx';
import Settings from '../components/Settings.jsx';
import { NoWalk, OtherStop, Overview, StopDetail, StopList, WalkProgress, WalkSummary } from '../components/panels.jsx';
import { areasNear, DEFAULT_RADIUS, knownAs, lookAround, lookUpOpening, SEARCH_RADIUS, within } from '../discover/wikipedia.js';
import { loadStoryLanguage, pickText, saveStoryLanguage } from '../i18n/story.js';
import { loadLanguage, saveLanguage, strings } from '../i18n/strings.js';
import { choiceOf, planAddForPlanning, stopsBeside } from '../library/catalogue.js';
import { isMadeUp, showStop } from '../library/library.js';
import { loadPlaces } from '../library/places.js';
import { budgetOf, loadPlanSettings, savePlanSettings } from '../library/planSettings.js';
import { loadStopTime, saveStopTime, stopTimer, withStopTime } from '../library/stopTime.js';
import { planSavePlanned, reachBox, showPlanned } from '../library/plannedWalk.js';
import { useCatalogue } from '../library/useCatalogue.js';
import { useLibrary } from '../library/useLibrary.js';
import {
  MOST_STOPS,
  planAddStops,
  planDeleteStop,
  planEditStop,
  planMarkStop,
  planMoveStop,
  planRemoveStop,
  stopsFromLibrary,
} from '../library/walkStops.js';
import MapView from '../map/MapView.jsx';
import { useLocation } from '../map/useLocation.js';
import { removeMap } from '../map/offlineMap.js';
import { boxAround, distanceToWalk } from '../map/walkMath.js';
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
const NO_STOPS = [];

/** Panels that belong to the open walk. */
const WALK_PANELS = ['stop', 'stops', 'overview', 'editStop', 'place', 'newStop'];
/** While these panels are open, the map also shows the stops beside the walk. */
const SHOWS_OTHERS = ['summary', 'stop', 'stops', 'overview', 'other'];
// Steps that opening a stop from the Places screen would break, so its button hides meanwhile.
const KEEPS_PLACES_CLOSED = ['place', 'newStop', 'editStop', 'plan', 'planPlace', 'planned', 'discoverPlace', 'foundStop'];
// While these panels are open, the map shows the places found on Wikipedia instead.
const SHOWS_FOUND = ['discover', 'found', 'foundStop'];
// Two points the same to Wikipedia, which gets them rounded to about 10 m.
const sameSpot = (a, b) => Boolean(a && b) && a.every((value, index) => value.toFixed(4) === b[index].toFixed(4));

export default function App({ openedLibrary }) {
  const { preference, choosePreference, theme } = useAppearance();
  const [language, setLanguage] = useState(() => loadLanguage(localStorage, navigator.language));
  const [storyChoice, setStoryChoice] = useState(() => loadStoryLanguage(localStorage));
  const [stopTime, setStopTime] = useState(() => loadStopTime(localStorage)); // the time at each stop: { kind, minutes }
  const library = useLibrary(openedLibrary);
  const location = useLocation();
  const [state, dispatch] = useReducer(walkReducer, initialWalkState);
  const [dialog, setDialog] = useState(openedLibrary.lost ? 'lost' : null); // 'settings', 'library', 'stops', 'places', 'lost' or null
  const [stopsFile, setStopsFile] = useState(null); // what readStopsFile() returned
  const [savedDraft, setStopDraft] = useState(null); // a new stop that is not saved yet
  const [savedEdit, setEditDraft] = useState(null); // changed texts of a stop that are not saved yet
  const [planDraft, setPlanDraft] = useState(() => loadPlanSettings(localStorage)); // the form of the planner
  // The walks the planner found since the form was sent, and the one shown: { walk, budget, leftOut, candidates }
  const [plans, setPlans] = useState({ list: [], at: 0 });
  const [view, setView] = useState(null); // what the map shows: { bounds, zoom }
  const [planBusy, setPlanBusy] = useState(false);
  const [planProblem, setPlanProblem] = useState(null);
  // The last search of Discover: { point, radius, places, reach, missing, problem }. `places` is null while
  // Wikipedia is asked; `reach` and `missing` are what lookAround() says about its answer.
  const [search, setSearch] = useState(null);
  const searchCount = useRef(0); // an answer to an older search is not shown
  // Areas on Wikipedia around the planner's start, for `About the area`:
  // { start, status, areas, chosenId, opening: { status, area } }. Only for the start it was asked for.
  const [areaSearch, setAreaSearch] = useState(null);
  const areaCount = useRef(0);
  const [savedFoundDraft, setFoundDraft] = useState(null); // a stop from a found place that is not saved yet
  const [appPlaces, setAppPlaces] = useState(NO_STOPS); // the stops of the app, to say which found places may be stops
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
  const { panel, stopId, otherId, foundId, walking } = state;
  // The planner offers every stop of the app within reach of its start, not only those the map has shown.
  const reach = useMemo(
    () => (panel === 'plan' && planDraft.start ? reachBox(planDraft.start, budgetOf(planDraft.budget), planDraft.loop) : null),
    [panel, planDraft.start, planDraft.budget, planDraft.loop],
  );
  const catalogue = useCatalogue(view?.bounds ?? null, reach);
  const planResult = plans.list[plans.at] ?? null;
  const editDraft = savedEdit?.walkId === walk.id && savedEdit.stopId === stopId ? savedEdit.texts : null;
  // Removing the last stop shortens the walk a moment before the state follows.
  const stopIndex = Math.min(state.stopIndex, walk.stops.length - 1);
  const planned = panel === 'planned' ? planResult?.walk : null;
  // The time at each stop of the settings, in copies of the stops for the panels that give times. The map and
  // the saves keep the walk as it is. A planned walk was found with the time chosen then; its figures follow a
  // new choice, its stops only at the next `Plan`.
  const timer = useMemo(() => stopTimer(stopTime, storyLanguage), [stopTime, storyLanguage]);
  const timed = useCallback(
    (shown) => (shown && stopTime.kind !== 'own' ? { ...shown, stops: withStopTime(shown.stops, timer) } : shown),
    [stopTime.kind, timer],
  );
  const timedWalk = useMemo(() => timed(walk), [timed, walk]);
  const timedPlanned = useMemo(() => timed(planned), [timed, planned]);
  const highlightedStopId = planned ? null : (stopId ?? (walking ? walk.stops[stopIndex].id : null));
  const choosingStart = useMemo(() => (planDraft.start ? { coordinates: planDraft.start } : NO_PLACE_YET), [planDraft.start]);
  const lookedAt = search?.point;
  const choosingLook = useMemo(() => (lookedAt ? { coordinates: lookedAt } : NO_PLACE_YET), [lookedAt]);
  let choosingPlace = null;
  if (panel === 'place') choosingPlace = stopDraft ?? NO_PLACE_YET;
  if (panel === 'planPlace') choosingPlace = choosingStart;
  if (panel === 'discoverPlace') choosingPlace = choosingLook;
  const schematic = mapAvailable && basemap === 'schematic';
  const reader = useReader(['stop', 'overview', 'other'].includes(panel));

  // Stops beside the walk: the person's other stops, and those of the app that are not in the library.
  const beside = useMemo(() => stopsBeside(library.data, walk, catalogue.stops), [library.data, walk, catalogue.stops]);
  const other = panel === 'other' ? beside.find(({ stop }) => stop.id === otherId) : null;
  // A planned walk shows the stops it left out instead, to add them from the map.
  const leftOut = useMemo(
    () =>
      planResult
        ? planResult.leftOut.map(({ id }) => ({ stop: planResult.candidates.find((stop) => stop.id === id), kind: 'leftOut' }))
        : NO_STOPS,
    [planResult],
  );

  // Places found on Wikipedia, within the radius chosen, each with what the person or the app already has.
  const myStops = useMemo(
    () => library.data.stops.filter(({ id }) => !isMadeUp(library.data, id)).map(showStop),
    [library.data],
  );
  const found = useMemo(
    () =>
      search?.places
        ? within(search.places, search.radius).map((place) => ({ ...place, known: place.isArea ? {} : knownAs(place, myStops, appPlaces) }))
        : NO_STOPS,
    [search, myStops, appPlaces],
  );
  const foundPins = useMemo(
    () =>
      found
        .filter(({ isArea }) => !isArea) // the point of an area is only its middle
        .map((place) => ({ stop: { id: place.id, location: { type: 'Point', coordinates: place.coordinates } }, kind: 'found', place })),
    [found],
  );
  const foundPlace = ['found', 'foundStop'].includes(panel) ? found.find(({ id }) => id === foundId) : null;
  const foundDraft = savedFoundDraft?.placeId === foundId ? savedFoundDraft : null;
  // The map shows where Discover looked once the answer is there, so the panel has its full height.
  const searchArea = useMemo(
    () => (search?.places ? boxAround(search.point, search.radius) : null),
    [search?.places, search?.point, search?.radius],
  );

  let otherStops = NO_STOPS;
  if (planned) otherStops = leftOut;
  else if (SHOWS_OTHERS.includes(panel)) otherStops = beside;
  else if (SHOWS_FOUND.includes(panel)) otherStops = foundPins;
  const appStops = useMemo(() => beside.filter(({ kind }) => kind === 'app').map(({ stop }) => stop), [beside]);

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
  const lastView = useRef({ panel, stopId, otherId, foundId });
  useEffect(() => {
    const last = lastView.current;
    if (panel === last.panel && stopId === last.stopId && otherId === last.otherId && foundId === last.foundId) return;
    lastView.current = { panel, stopId, otherId, foundId };

    let target = 'panel-title';
    if (panel === 'summary') {
      target = PANEL_OPENERS[last.panel];
      if (last.stopId) target = `pin-${last.stopId}`;
      if (last.otherId) target = `other-${last.otherId}`;
    }
    sheetRef.current.scrollTop = 0;
    // Back from a found place, the list shows it again where it was.
    const row = panel === 'discover' && last.panel === 'found' && document.getElementById(`found-row-${last.foundId}`);
    if (row) {
      row.focus({ preventScroll: true });
      row.scrollIntoView({ block: 'nearest' });
      return;
    }
    document.getElementById(target)?.focus({ preventScroll: true });
  }, [panel, stopId, otherId, foundId]);

  // A stop beside the walk that is gone, such as after another walk was opened, has nothing to show.
  useEffect(() => {
    if (panel === 'other' && !other) dispatch({ type: 'closePanel' });
  }, [panel, other]);
  useEffect(() => {
    if (['found', 'foundStop'].includes(panel) && !foundPlace) dispatch({ type: 'closePanel' });
  }, [panel, foundPlace]);
  // With no walk open, such as after the open walk was deleted, the panels of a walk have nothing to show.
  useEffect(() => {
    if (!library.hasWalk && (walking || WALK_PANELS.includes(panel))) dispatch({ type: 'changeWalk' });
  }, [library.hasWalk, walking, panel]);

  // The stops of the app, read once there are found places to compare them with.
  const hasFound = Boolean(search?.places?.length);
  useEffect(() => {
    if (hasFound) loadPlaces().then(setAppPlaces);
  }, [hasFound]);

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
  const openOther = useCallback((id) => dispatch({ type: 'openOther', stopId: id }), []);
  const openFound = useCallback((id) => dispatch({ type: 'openFound', foundId: id }), []);

  // A stop chosen on the Places screen. One of the app may be in a file not read yet: it opens once
  // the file is there, because a panel for a stop that is not beside the walk closes at once.
  const [wantedOther, setWantedOther] = useState(null);
  const openFromPlaces = (entry) => {
    setDialog(null);
    if (walk.stops.some(({ id }) => id === entry.id)) {
      setWantedOther(null);
      openStop(entry.id);
      return;
    }
    setWantedOther(entry.id);
    if (entry.file) catalogue.load(entry.file);
  };
  useEffect(() => {
    if (!wantedOther || !beside.some(({ stop }) => stop.id === wantedOther)) return;
    setWantedOther(null);
    openOther(wantedOther);
  }, [wantedOther, beside, openOther]);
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
  const chooseStopTime = (next) => {
    saveStopTime(localStorage, next);
    setStopTime(next);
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
  const editStops = library.hasWalk && {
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

  // A stop beside the walk goes into it, or into the library for planned walks, or away.
  const canAddToWalk = library.hasWalk && !walk.illustrative && walk.stops.length < MOST_STOPS;
  const addOther = async ({ stop, kind }, before) => {
    const choice =
      kind === 'app'
        ? choiceOf(library.data, stop)
        : { change: 'identical', record: library.data.stops.find(({ id }) => id === stop.id), inWalk: false };
    const plan = planAddStops(library.data, walk.id, [choice], before);
    await changeStops(plan);
    dispatch({ type: 'openStop', stopId: stop.id, stopIds: plan.walk.stopIds });
  };
  const planOther = ({ stop }) => addForPlanning([stop]);
  const markOther = (marks) => library.saveImport(planMarkStop(library.data, null, otherId, marks));
  const deleteOther = async () => {
    await library.saveImport(planDeleteStop(library.data, otherId));
    closePanel();
  };
  const inNoWalk = (id) => !library.data.walks.some(({ stopIds }) => stopIds.includes(id));
  const addForPlanning = (stops) => library.saveImport(planAddForPlanning(library.data, stops));
  const choosePlace = () => {
    const draft = stopDraft ?? { ...emptyStop(storyLanguage), walkId: walk.id };
    setStopDraft({ ...draft, coordinates: placeRef.current() });
    dispatch({ type: 'openNewStop' });
  };

  /**
   * From the form, the most stops that fit. `chosenIds` puts exactly these in order, for `Leave out` and
   * `Add anyway`, in place of the walk shown. `another` is a random mix other than the walks found so far.
   */
  const findWalk = async (candidates, { chosenIds, another = false } = {}) => {
    setPlanBusy(true);
    setPlanProblem(null);
    const budget = budgetOf(planDraft.budget);
    try {
      const found = await askPlan({
        start: planDraft.start,
        stops: candidates.map((stop) => ({ id: stop.id, coordinates: stop.location.coordinates, visitMinutes: timer(stop) })),
        budget,
        loop: planDraft.loop,
        avoidSteps: planDraft.avoidSteps,
        chosenIds,
        ...(another && {
          seed: Math.floor(Math.random() * 2 ** 32),
          avoid: plans.list.map((result) => result.walk.stops.map(({ id }) => id)),
        }),
      });
      if (found.problem) setPlanProblem(found.problem);
      else if (another && found.same) setPlanProblem('noOtherWalk');
      else if (!found.stopIds.length) setPlanProblem('nothingFits');
      else if (!found.route) setPlanProblem('failed');
      else {
        const result = { walk: showPlanned(library.data, planDraft, found), budget, leftOut: found.leftOut, candidates };
        setPlans(({ list, at }) => {
          if (chosenIds) return { list: list.with(at, result), at };
          if (another) return { list: [...list, result], at: list.length };
          return { list: [result], at: 0 };
        });
        dispatch({ type: 'openPlanned' });
      }
    } catch (error) {
      console.warn('No walk could be planned.', error);
      setPlanProblem('failed');
    } finally {
      setPlanBusy(false);
    }
  };
  const changePlanDraft = (draft) => {
    setPlanDraft(draft);
    savePlanSettings(localStorage, draft);
  };
  /**
   * `About the area` of a planned walk. Wikipedia gets only the start chosen on the map, then the title
   * of the area chosen, and only after a tap. Another walk from the same start keeps the choice: the
   * same within the 10 m that Wikipedia gets.
   */
  const areaHere = areaSearch && sameSpot(areaSearch.start, planDraft.start) ? areaSearch : null;
  const lookForAreas = async () => {
    const { start } = planDraft;
    areaCount.current += 1;
    const count = areaCount.current;
    setAreaSearch({ start, status: 'looking', areas: [], chosenId: null, opening: null });
    try {
      const { places } = await lookAround(start, SEARCH_RADIUS);
      if (count === areaCount.current) setAreaSearch((last) => ({ ...last, status: 'found', areas: areasNear(places) }));
    } catch (error) {
      console.warn('Wikipedia could not be reached.', error);
      if (count === areaCount.current) setAreaSearch((last) => ({ ...last, status: 'failed' }));
    }
  };
  const chooseArea = async (place) => {
    const chosen = (opening) => (last) => (last?.chosenId === place.id ? { ...last, opening } : last);
    setAreaSearch((last) => ({ ...last, chosenId: place.id, opening: { status: 'looking' } }));
    try {
      const area = await lookUpOpening(place);
      setAreaSearch(chosen(area ? { status: 'found', area } : { status: 'none' }));
    } catch (error) {
      console.warn('The opening could not be read.', error);
      setAreaSearch(chosen({ status: 'failed' }));
    }
  };
  const leaveOutArea = () => setAreaSearch((last) => ({ ...last, chosenId: null, opening: null }));

  // `withArea` is false when the app has its own texts on the areas of the walk, and Wikipedia was not offered.
  const savePlanned = async (title, withArea) => {
    const area = withArea && areaHere?.opening?.status === 'found' ? areaHere.opening.area : null;
    await library.saveImport(planSavePlanned(area ? { ...planResult.walk, area } : planResult.walk, title));
    setPlans({ list: [], at: 0 });
    setAreaSearch(null);
    setPlanDraft((draft) => ({ ...draft, start: null })); // the other choices are remembered
    dispatch({ type: 'changeWalk' });
  };

  /**
   * Discover. Wikipedia gets only the point chosen on the map, and only after `Look here` or
   * `Try again` is tapped. Another radius is chosen from the same answer.
   */
  const lookAt = async (point) => {
    searchCount.current += 1;
    const count = searchCount.current;
    setSearch((last) => ({ point, radius: last?.radius ?? DEFAULT_RADIUS, places: null, problem: null }));
    dispatch({ type: 'openDiscover' });
    try {
      const answer = await lookAround(point, SEARCH_RADIUS);
      if (count === searchCount.current) setSearch((last) => ({ ...last, ...answer }));
    } catch (error) {
      console.warn('Wikipedia could not be reached.', error);
      if (count === searchCount.current) setSearch((last) => ({ ...last, problem: 'unreachable' }));
    }
  };
  const startDiscover = () => {
    searchCount.current += 1;
    setSearch(null);
    setFoundDraft(null);
    setDialog(null);
    dispatch({ type: 'openDiscoverPlace', searched: false });
  };
  // A stop made from a found place is in no walk, like one added for planning. Its card opens.
  const saveFoundStop = async (record) => {
    await library.saveImport({ walk: null, stops: [record], removedStopIds: [] });
    setFoundDraft(null);
    openOther(record.id);
  };

  let selectOther = openOther;
  if (planned) selectOther = (id) => document.getElementById(`left-${id}`)?.focus();
  else if (SHOWS_FOUND.includes(panel)) selectOther = openFound;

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
        onPlaces={KEEPS_PLACES_CLOSED.includes(panel) ? null : () => setDialog('places')}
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
            otherStops={otherStops}
            selectedOtherId={(other && otherId) || (foundPlace && foundId) || null}
            area={SHOWS_FOUND.includes(panel) ? searchArea : null}
            onSelectStop={planned ? (id) => document.getElementById(`planned-${id}`)?.focus() : openStop}
            onSelectOther={selectOther}
            onView={setView}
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
        <div className={['newStop', 'editStop', 'plan', 'foundStop'].includes(panel) ? 'dock dock-form' : 'dock'}>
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
            {panel === 'stop' && library.hasWalk && (
              <StopDetail
                stop={walk.stops[stopIndex]}
                number={stopIndex + 1}
                illustrative={walk.illustrative}
                text={text}
                language={language}
                storyLanguage={storyLanguage}
                reader={reader}
                position={location.position}
                onEdit={() => dispatch({ type: 'openEdit' })}
                suggested={library.data.stops.find(({ id }) => id === stopId)?.suggested ?? false}
                onMark={walk.illustrative ? null : markStop}
                onClose={closePanel}
              />
            )}
            {other && (
              <OtherStop
                key={other.stop.id}
                stop={other.stop}
                kind={other.kind}
                walk={walk}
                suggested={library.data.stops.find(({ id }) => id === otherId)?.suggested ?? false}
                text={text}
                language={language}
                storyLanguage={storyLanguage}
                reader={reader}
                position={location.position}
                onAdd={canAddToWalk ? (before) => addOther(other, before) : null}
                onPlan={other.kind === 'app' && library.available ? () => planOther(other) : null}
                onMark={markOther}
                onDelete={other.kind === 'mine' && inNoWalk(otherId) ? deleteOther : null}
                onClose={closePanel}
              />
            )}
            {panel === 'editStop' && library.hasWalk && (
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
            {panel === 'overview' && library.hasWalk && (
              <Overview walk={timedWalk} text={text} storyLanguage={storyLanguage} reader={reader} onClose={closePanel} />
            )}
            {panel === 'stops' && library.hasWalk && (
              <StopList
                walk={timedWalk}
                text={text}
                language={language}
                storyLanguage={storyLanguage}
                edit={editStops}
                onSelect={openStop}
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
                onDraft={changePlanDraft}
                library={library.data}
                appStops={appStops}
                timer={timer}
                text={text}
                language={language}
                busy={planBusy}
                problem={planProblem}
                onChooseStart={() => dispatch({ type: 'openPlanPlace' })}
                onAddApp={library.available ? addForPlanning : null}
                onFind={(candidates) => findWalk(candidates)}
                onClose={() => dispatch({ type: 'endWalk' })}
              />
            )}
            {panel === 'planPlace' && (
              <ChoosePlace
                text={{ ...text, placeTitle: text.startTitle, placeHint: text.startHint }}
                onChoose={() => {
                  changePlanDraft({ ...planDraft, start: placeRef.current() });
                  setPlanProblem(null);
                  closePanel();
                }}
                onCancel={closePanel}
              />
            )}
            {panel === 'discoverPlace' && (
              <ChoosePlace
                text={{ ...text, placeTitle: text.discoverTitle, placeHint: text.discoverHint, placeHere: text.lookHere }}
                onChoose={() => lookAt(placeRef.current())}
                onCancel={closePanel}
              />
            )}
            {panel === 'discover' && search && (
              <DiscoverResults
                search={search}
                found={found}
                text={text}
                language={language}
                storyLanguage={storyLanguage}
                onRadius={(radius) => setSearch((last) => ({ ...last, radius }))}
                onOpen={openFound}
                onRetry={() => lookAt(search.point)}
                onElsewhere={() => dispatch({ type: 'openDiscoverPlace', searched: true })}
                onClose={closePanel}
              />
            )}
            {panel === 'found' && foundPlace && (
              <FoundPlace
                key={foundPlace.id}
                place={foundPlace}
                text={text}
                language={language}
                storyLanguage={storyLanguage}
                onMakeStop={library.available ? () => dispatch({ type: 'openFoundStop' }) : null}
                onClose={closePanel}
              />
            )}
            {panel === 'foundStop' && foundPlace && (
              <FoundStop
                place={foundPlace}
                draft={foundDraft ?? foundStopDraft(foundPlace, storyLanguage)}
                onDraft={setFoundDraft}
                text={text}
                onSave={saveFoundStop}
                onCancel={closePanel}
              />
            )}
            {planned && (
              <PlannedWalk
                walk={timedPlanned}
                result={planResult}
                candidates={planResult.candidates}
                text={text}
                language={language}
                storyLanguage={storyLanguage}
                busy={planBusy}
                problem={planProblem}
                onChange={(ids) => findWalk(planResult.candidates, { chosenIds: ids })}
                onAnother={() => findWalk(planResult.candidates, { another: true })}
                onPrevious={
                  plans.at > 0
                    ? () => {
                        setPlanProblem(null);
                        setPlans(({ list, at }) => ({ list, at: at - 1 }));
                      }
                    : null
                }
                area={areaHere}
                onLookForAreas={lookForAreas}
                onChooseArea={chooseArea}
                onLeaveOutArea={leaveOutArea}
                onSave={savePlanned}
                onBack={closePanel}
                onClose={closePanel}
              />
            )}
            {panel === 'summary' && !walking && !library.hasWalk && (
              <NoWalk
                text={text}
                onLibrary={() => setDialog('library')}
                onPlan={mapAvailable && library.available ? () => dispatch({ type: 'openPlan' }) : null}
                onPlaces={() => setDialog('places')}
              />
            )}
            {panel === 'summary' && !walking && library.hasWalk && (
              <WalkSummary
                walk={timedWalk}
                text={text}
                language={language}
                storyLanguage={storyLanguage}
                routeProblem={routeProblem}
                onCalculate={calculateRoute}
                onAbout={openOverview}
                onStart={() => dispatch({ type: 'startWalk' })}
                onStops={openStops}
                onLibrary={() => setDialog('library')}
              />
            )}
            {panel === 'summary' && walking && library.hasWalk && (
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
          onLanguage={chooseLanguage}
          storyChoice={storyChoice}
          onStoryChoice={chooseStoryLanguage}
          stopTime={stopTime}
          onStopTime={chooseStopTime}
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
      {dialog === 'places' && (
        <Places
          library={library.data}
          text={text}
          language={language}
          storyLanguage={storyLanguage}
          position={location.position}
          locationProblem={location.problem}
          onNearest={location.turnOn}
          onOpen={openFromPlaces}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'library' && (
        <Library
          library={library}
          catalogue={catalogue}
          text={text}
          storyLanguage={storyLanguage}
          onOpen={openWalk}
          onSave={saveImport}
          onDelete={async (id, options) => {
            await library.deleteWalk(id, options);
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
          onDiscover={mapAvailable ? startDiscover : null}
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
