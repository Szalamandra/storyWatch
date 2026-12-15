import { useEffect, useState } from 'react';
import { STYLE_URLS } from '../map/basemap.js';
import { addressesFor, removeMap, saveMap, savedMapOf } from '../map/offlineMap.js';

/** Saving the street map around the walk, for use without internet. Only shown where it works. */
export default function SavedMap({ walk, text, language }) {
  const [saved, setSaved] = useState(undefined); // undefined while looking, null if nothing is saved
  const [progress, setProgress] = useState(null); // [done, total] while saving
  const [problem, setProblem] = useState(null);

  useEffect(() => {
    let current = true;
    setSaved(undefined);
    savedMapOf(walk.id).then((found) => current && setSaved(found), () => current && setSaved(null));
    return () => {
      current = false;
    };
  }, [walk.id]);

  const save = async () => {
    setProblem(null);
    setProgress([0, 0]);
    try {
      const fetchJson = async (url) => {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`${url}: ${response.status}`);
        return response.json();
      };
      const urls = Object.values(STYLE_URLS);
      const styles = await Promise.all(urls.map(fetchJson));
      const addresses = await addressesFor(walk, styles, urls, fetchJson);
      setSaved(await saveMap(walk.id, addresses, (done, total) => setProgress([done, total])));
    } catch (error) {
      console.warn('The map could not be saved.', error);
      setProblem(error.message === 'tooBig' ? 'tooBig' : 'failed');
    } finally {
      setProgress(null);
    }
  };
  const remove = async () => {
    await removeMap(walk.id);
    setSaved(null);
  };

  if (saved === undefined) return null;
  const megabytes = (bytes) => new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(Math.max(0.1, bytes / 1e6));
  const date = saved && new Intl.DateTimeFormat(language, { dateStyle: 'medium' }).format(new Date(saved.savedAt));
  return (
    <section className="passage">
      <h3>{text.savedMap}</h3>
      <p>{saved ? text.savedMapDone(date, megabytes(saved.bytes)) : text.savedMapHint}</p>
      <div role="status">
        {progress && <p className="subtitle">{text.savingMap(...progress)}</p>}
        {problem && <p className="message">{text.savedMapProblem[problem]}</p>}
      </div>
      <div className="actions">
        {saved && (
          <button type="button" className="button" disabled={Boolean(progress)} onClick={remove}>
            {text.remove}
          </button>
        )}
        <button type="button" className="button" disabled={Boolean(progress)} onClick={save}>
          {saved ? text.saveMapAgain : text.saveMap}
        </button>
      </div>
    </section>
  );
}
