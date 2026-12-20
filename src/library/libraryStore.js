// The only file that touches IndexedDB. Everything else works with plain objects.
//
//   stops  { id, base, overrides, suggested }   base = imported content, overrides = local edits
//   walks  { id, illustrative, title, …, stopIds, savedAt }   stops by ID, never copies
//          addedStopIds, ownOrder: what was changed in the app, see walkStops.js
//          ownRoute, start: calculated in the app, see ../routing/
//   meta   single values by name
import { openDB } from 'idb';

const VERSION = 1;

/** Opens the library. Throws if this device does not allow a database. */
export async function openLibraryStore(name = 'storywatch') {
  const db = await openDB(name, VERSION, {
    upgrade(database) {
      database.createObjectStore('stops', { keyPath: 'id' });
      database.createObjectStore('walks', { keyPath: 'id' });
      database.createObjectStore('meta');
    },
  });

  /** Runs `work` in one transaction. If anything in it fails, nothing is changed. */
  async function change(work) {
    const transaction = db.transaction(['stops', 'walks', 'meta'], 'readwrite');
    // A failed request also fails the transaction, which is awaited below. One report is enough.
    const quietly = (promise) => void promise.catch(() => {});
    quietly(transaction.done);
    try {
      work({
        put: (store, value, key) => quietly(transaction.objectStore(store).put(value, key)),
        remove: (store, key) => quietly(transaction.objectStore(store).delete(key)),
        clear: (store) => quietly(transaction.objectStore(store).clear()),
      });
    } catch (error) {
      transaction.abort();
      throw error;
    }
    await transaction.done;
  }

  return {
    async read() {
      const transaction = db.transaction(['stops', 'walks', 'meta']);
      const [walks, stops, openWalkId, newPreferences] = await Promise.all([
        transaction.objectStore('walks').getAll(),
        transaction.objectStore('stops').getAll(),
        transaction.objectStore('meta').get('openWalkId'),
        transaction.objectStore('meta').get('newPreferences'),
      ]);
      return { walks, stops, openWalkId: openWalkId ?? null, newPreferences: newPreferences ?? null };
    },

    /**
     * Puts a checked backup in place of everything. Preferences live outside the database, so they
     * wait here until the app starts again. That way they change only together with the library.
     */
    restore({ library, preferences }) {
      return change(({ put, clear }) => {
        for (const store of ['stops', 'walks', 'meta']) clear(store);
        for (const stop of library.stops) put('stops', stop);
        for (const walk of library.walks) put('walks', walk);
        put('meta', library.walks[0]?.id ?? null, 'openWalkId');
        put('meta', preferences, 'newPreferences');
      });
    },

    preferencesApplied() {
      return change(({ remove }) => remove('meta', 'newPreferences'));
    },

    /** Saves what planImport() worked out, and opens the walk. Without a walk, only stops change. */
    saveImport({ walk, stops, removedStopIds }) {
      return change(({ put, remove }) => {
        if (walk) put('walks', walk);
        for (const stop of stops) put('stops', stop);
        for (const id of removedStopIds) remove('stops', id);
        if (walk) put('meta', walk.id, 'openWalkId');
      });
    },

    /** Deletes what planDelete() worked out. */
    deleteWalk({ walkId, stopIds }) {
      return change(({ remove }) => {
        remove('walks', walkId);
        for (const id of stopIds) remove('stops', id);
      });
    },

    /** null leaves no walk open, and the start panel shows. */
    setOpenWalk(id) {
      return change(({ put }) => put('meta', id, 'openWalkId'));
    },

    close: () => db.close(),
  };
}
