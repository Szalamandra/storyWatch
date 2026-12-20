import { useCallback, useState } from 'react';
import { planDelete, showWalk } from './library.js';
import { sameContent } from './importPlan.js';
import { openLibraryStore } from './libraryStore.js';
import { savePreferences } from './preferences.js';
import { findSafetyCopy, updateSafetyCopy } from './safetyCopy.js';

/**
 * What the app shows when no walk is open, such as at the first start: no stops and no route, so the map
 * shows the stops of the app around Krisztina tér and the panel offers to choose a walk.
 */
export const NO_WALK = Object.freeze({ id: null, illustrative: false, title: {}, stops: [] });

const EMPTY = { walks: [], stops: [], openWalkId: null };

/**
 * Runs before the first screen, behind the loading page. Never fails: `store` is then null.
 * `lost` is the safety copy, if the library is empty although it should not be.
 */
export async function openLibrary() {
  try {
    const store = await openLibraryStore();
    const data = await store.read();
    if (data.newPreferences) {
      savePreferences(data.newPreferences);
      await store.preferencesApplied();
      updateSafetyCopy(data);
    }
    const lost = data.walks.length === 0 ? await findSafetyCopy() : null;
    return { store, data, lost };
  } catch (error) {
    console.warn('The library cannot be opened.', error);
    return { store: null, data: EMPTY, lost: null };
  }
}

const withOpenWalk = (data, previous) => {
  const walk = showWalk(data, data.openWalkId) ?? NO_WALK;
  // The map moves when it gets another walk object, so an unchanged walk stays the same object.
  return { data, walk: previous && sameContent(previous, walk) ? previous : walk };
};

export function useLibrary({ store, data: initial, lost }) {
  const [{ data, walk }, setShown] = useState(() => withOpenWalk(initial));

  const refresh = useCallback(async () => {
    const next = await store.read();
    setShown((shown) => withOpenWalk(next, shown.walk));
    return next;
  }, [store]);

  return {
    available: store !== null,
    data,
    walk,
    hasWalk: walk !== NO_WALK,
    lost,
    async saveImport(plan) {
      await store.saveImport(plan);
      navigator.storage?.persist?.(); // Asks the device not to clear the library when space is low.
      updateSafetyCopy(await refresh());
    },
    async deleteWalk(id, options) {
      await store.deleteWalk(planDelete(data, id, options));
      updateSafetyCopy(await refresh());
    },
    /** Replaces everything and starts the app again, which shows the loading page meanwhile. */
    async restore(backup) {
      await store.restore(backup);
      window.location.reload();
    },
    async openWalk(id) {
      if (store) {
        await store.setOpenWalk(id);
        await refresh();
      }
    },
  };
}
