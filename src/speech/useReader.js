import { useCallback, useEffect, useRef, useState } from 'react';
import { androidSpeech } from '../platform/android.js';
import { browserSpeech } from './browserSpeech.js';
import { chooseVoice } from './chooseVoice.js';
import { splitSentences } from './sentences.js';

const speech = androidSpeech ?? browserSpeech;

/** A phone short of memory may fail to start its speech engine once, so ask twice before giving up. */
async function findVoices() {
  for (const wait of [0, 2000]) {
    await new Promise((resolve) => setTimeout(resolve, wait));
    const voices = await speech?.voices().catch(() => []);
    if (voices?.length) return voices;
  }
  return [];
}

/**
 * Reads one text aloud at a time.
 *
 * `needed` is false until something readable is on screen, so the speech engine does not start
 * with the app. `voices` is null until they are known.
 */
export function useReader(needed) {
  const [voices, setVoices] = useState(null);
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useState(null); // null, 'error', 'onlineVoice' or 'soundInUse'
  const currentId = useRef(null);
  const failure = useRef('error'); // what it most likely means if the current voice fails

  useEffect(() => {
    if (!needed) return undefined;
    let current = true;
    const load = () => findVoices().then((list) => current && setVoices(list));
    // Someone may come back from installing a voice, and reading may have ended meanwhile.
    const onVisible = async () => {
      if (document.hidden) return;
      load();
      if (currentId.current && speech.current && (await speech.current()) !== currentId.current) {
        currentId.current = null;
        setReading(false);
      }
    };
    load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      current = false;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [needed]);

  useEffect(
    () =>
      speech?.onEnded(({ id, reason }) => {
        if (id !== currentId.current) return;
        currentId.current = null;
        setReading(false);
        if (reason === 'error') setProblem(failure.current);
      }),
    [],
  );

  /** Reads `parts` from the one at `from`. A text being read ends first, so a tap can move the voice on. */
  const start = async ({ title, stopLabel, language, parts, from = 0 }) => {
    const id = crypto.randomUUID();
    const voice = chooseVoice(voices, language);
    currentId.current = id;
    failure.current = voice.offline ? 'error' : 'onlineVoice';
    setProblem(null);
    setReading(true);
    try {
      await speech.read({
        id,
        title,
        stopLabel,
        voice: voice.id,
        sentences: parts.slice(from).flatMap((part) => splitSentences(part, language)),
      });
    } catch (error) {
      console.warn('Reading aloud failed.', error);
      if (currentId.current !== id) return;
      currentId.current = null;
      setReading(false);
      setProblem(error.code === 'SOUND_IN_USE' ? 'soundInUse' : failure.current);
    }
  };

  const stop = useCallback(() => {
    setProblem(null);
    if (!currentId.current) return;
    currentId.current = null;
    setReading(false);
    speech.stop();
  }, []);

  return {
    reading,
    problem,
    start,
    stop,
    /** undefined while the voices are loading, null if there is none for this language */
    voiceFor: (language) => voices && chooseVoice(voices, language),
    installVoices: speech?.openVoiceSetup,
  };
}
