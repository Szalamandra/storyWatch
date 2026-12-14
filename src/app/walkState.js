export const initialWalkState = {
  panel: 'summary', // 'summary', 'stop', 'stops', 'overview', 'place' and 'newStop' to add a stop, or 'editStop'
  stopId: null,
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
    case 'openOverview':
      return { ...state, panel: 'overview', stopId: null };
    case 'openStops':
      return { ...state, panel: 'stops', stopId: null };
    case 'openPlace':
      return { ...state, panel: 'place', stopId: null };
    case 'openNewStop':
      return { ...state, panel: 'newStop', stopId: null };
    // The stop stays selected, and closing goes back to it.
    case 'openEdit':
      return { ...state, panel: 'editStop' };
    // After adding, moving or removing, a walk in progress stays at the same stop.
    case 'stopsChanged':
      return { ...state, panel: 'stops', stopId: null, stopIndex: Math.max(0, action.stopIndex) };
    case 'closePanel':
      if (['place', 'newStop'].includes(state.panel)) return { ...state, panel: 'stops' };
      if (state.panel === 'editStop') return { ...state, panel: 'stop' };
      return { ...state, panel: 'summary', stopId: null };
    case 'startWalk':
      return { panel: 'summary', stopId: null, walking: true, stopIndex: 0 };
    case 'endWalk':
    case 'changeWalk':
      return initialWalkState;
    case 'step':
      return { ...state, stopIndex: state.stopIndex + action.by };
    default:
      throw new Error(`Unknown action: ${action.type}`);
  }
}
