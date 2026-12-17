export const initialWalkState = {
  // 'summary', 'stop', 'stops', 'overview', 'place' and 'newStop' to add a stop, 'editStop',
  // 'other' for a stop beside the walk, 'plan', 'planPlace' and 'planned' to plan a walk, or
  // 'discoverPlace', 'discover', 'found' and 'foundStop' to find places on Wikipedia
  panel: 'summary',
  stopId: null,
  otherId: null, // the stop beside the walk that is open
  foundId: null, // the place found on Wikipedia that is open
  searched: false, // whether Discover has results to go back to
  walking: false,
  stopIndex: 0,
};

/** `stopIds` is the ordered list of stops, so opening a pin also moves the walk to it. */
export function walkReducer(state, action) {
  switch (action.type) {
    case 'openStop':
      return {
        ...state,
        panel: 'stop',
        stopId: action.stopId,
        stopIndex: action.stopIds.indexOf(action.stopId),
      };
    case 'openOther':
      return { ...state, panel: 'other', stopId: null, otherId: action.stopId };
    case 'openOverview':
      return { ...state, panel: 'overview', stopId: null };
    case 'openStops':
      return { ...state, panel: 'stops', stopId: null };
    case 'openPlace':
      return { ...state, panel: 'place', stopId: null };
    case 'openNewStop':
      return { ...state, panel: 'newStop', stopId: null };
    case 'openPlan':
      return { ...state, panel: 'plan', stopId: null };
    case 'openPlanPlace':
      return { ...state, panel: 'planPlace', stopId: null };
    case 'openPlanned':
      return { ...state, panel: 'planned', stopId: null };
    case 'openDiscoverPlace':
      return { ...state, panel: 'discoverPlace', stopId: null, otherId: null, foundId: null, searched: action.searched };
    case 'openDiscover':
      return { ...state, panel: 'discover', stopId: null, otherId: null, foundId: null, searched: true };
    case 'openFound':
      return { ...state, panel: 'found', stopId: null, otherId: null, foundId: action.foundId };
    case 'openFoundStop':
      return { ...state, panel: 'foundStop' };
    // The stop stays selected, and closing goes back to it.
    case 'openEdit':
      return { ...state, panel: 'editStop' };
    // After adding, moving or removing, a walk in progress stays at the same stop. Saving can take a
    // moment for the route, and a panel opened meanwhile stays open, unless its stop is gone.
    case 'stopsChanged': {
      const stopIndex = Math.max(0, action.stopIndex);
      if (['place', 'newStop'].includes(state.panel)) return { ...state, panel: 'stops', stopId: null, stopIndex };
      if (state.stopId && !action.stopIds.includes(state.stopId)) return { ...state, panel: 'summary', stopId: null, stopIndex };
      return { ...state, stopIndex };
    }
    case 'closePanel':
      if (['place', 'newStop'].includes(state.panel)) return { ...state, panel: 'stops' };
      if (state.panel === 'editStop') return { ...state, panel: 'stop' };
      if (['planPlace', 'planned'].includes(state.panel)) return { ...state, panel: 'plan' };
      if (state.panel === 'foundStop') return { ...state, panel: 'found' };
      if (state.panel === 'found' || (state.panel === 'discoverPlace' && state.searched)) {
        return { ...state, panel: 'discover', foundId: null };
      }
      return { ...state, panel: 'summary', stopId: null, otherId: null, foundId: null };
    case 'startWalk':
      return { ...initialWalkState, walking: true };
    case 'endWalk':
    case 'changeWalk':
      return initialWalkState;
    case 'step':
      return { ...state, stopIndex: state.stopIndex + action.by };
    default:
      throw new Error(`Unknown action: ${action.type}`);
  }
}
