import { useCallback, useEffect, useMemo, useState } from 'react';
import { loadCatalogueFile, loadCatalogueIndex, overlaps } from './catalogue.js';

/**
 * The catalogue of the app. Files are read when their area comes into `view` ([west, south, east,
 * north] or null), so a growing catalogue does not slow down the start.
 */
export function useCatalogue(view) {
  const [index, setIndex] = useState([]);
  const [files, setFiles] = useState({}); // name → checked file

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

  useEffect(() => {
    if (!view) return;
    for (const { name, bounds } of index) {
      if (!(name in files) && overlaps(bounds, view)) {
        setFiles((loaded) => (name in loaded ? loaded : { ...loaded, [name]: null })); // asked once
        read(name).catch((error) => console.warn(`The stops of ${name} cannot be read.`, error));
      }
    }
  }, [index, files, view, read]);

  const stops = useMemo(() => {
    const seen = new Set();
    return Object.values(files)
      .filter(Boolean)
      .flatMap((file) => file.walk?.stops ?? file.stops)
      .filter(({ id }) => !seen.has(id) && seen.add(id));
  }, [files]);

  return {
    stops,
    walks: index.filter(({ kind }) => kind === 'walk'),
    /** The whole file of a walk, as the import preview wants it: { file, problems, warnings }. */
    readWalk: (name) => loadCatalogueFile(name),
  };
}
