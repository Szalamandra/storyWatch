import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { loadCatalogueFile, loadCatalogueIndex, overlaps } from './catalogue.js';

/**
 * The catalogue of the app. Files are read when their area comes into `view` ([west, south, east,
 * north] or null), so a growing catalogue does not slow down the start. `reach` is another such box or
 * null: the planner's, whose stops must all be read wherever the map is.
 */
export function useCatalogue(view, reach = null) {
  const [index, setIndex] = useState([]);
  const [files, setFiles] = useState({}); // name → checked file
  const asked = useRef(new Set()); // each file is read once

  useEffect(() => {
    let current = true;
    loadCatalogueIndex().then((list) => current && setIndex(list));
    return () => {
      current = false;
    };
  }, []);

  const read = useCallback(async (name) => {
    const { file } = await loadCatalogueFile(name);
    if (file) setFiles((loaded) => ({ ...loaded, [name]: file }));
    return file;
  }, []);

  /** Reads a file now, wherever the map is: the Places screen opens stops out of view. */
  const load = useCallback(
    (name) => {
      if (asked.current.has(name)) return;
      asked.current.add(name);
      read(name).catch((error) => console.warn(`The stops of ${name} cannot be read.`, error));
    },
    [read],
  );

  useEffect(() => {
    const areas = [view, reach].filter(Boolean);
    for (const { name, bounds } of index) if (areas.some((area) => overlaps(bounds, area))) load(name);
  }, [index, view, reach, load]);

  const stops = useMemo(() => {
    const seen = new Set();
    return Object.values(files)
      .filter(Boolean)
      .flatMap((file) => file.walk?.stops ?? file.stops)
      .filter(({ id }) => !seen.has(id) && seen.add(id));
  }, [files]);

  return {
    stops,
    load,
    walks: index.filter(({ kind }) => kind === 'walk'),
    /** The whole file of a walk, as the import preview wants it: { file, problems, warnings }. */
    readWalk: (name) => loadCatalogueFile(name),
  };
}
