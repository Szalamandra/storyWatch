import { useEffect } from 'react';
import { ListenIcon, StopIcon } from './icons.jsx';

/** Starts reading `parts` aloud from the part at `from`; the text being read, if any, ends first. */
export const readAloud = (reader, { title, language, parts, text }, from = 0) =>
  reader.start({ title, stopLabel: text.stopListening, language, parts, from });

/**
 * Reads `parts` aloud in `language`, the language of the text shown. Give it a `key` that changes
 * with the text: reading stops when this goes away, so closing a card or changing stop ends it.
 * With `jumps`, a tap on a sentence moves the voice there, and a hint says so while it reads.
 */
export default function Listen({ reader, title, parts, language, text, jumps = false }) {
  const { reading, problem, stop, voiceFor, installVoices } = reader;
  const voice = voiceFor(language);
  const worksOffline = voice === undefined || voice?.offline;

  useEffect(() => stop, [stop]);

  return (
    <div className="listen">
      <button
        type="button"
        className="button listen-button"
        disabled={!voice && !reading}
        aria-describedby="listen-note"
        onClick={() => (reading ? stop() : readAloud(reader, { title, language, parts, text }))}
      >
        {reading ? <StopIcon /> : <ListenIcon />}
        {reading ? text.stopListening : text.listen}
      </button>
      <div id="listen-note" aria-live="polite">
        {voice === null && <p className="listen-note">{text.noVoice[language]}</p>}
        {voice && !voice.offline && <p className="listen-note">{text.onlineVoice}</p>}
        {problem && <p className="listen-note">{text.listenProblem[problem]}</p>}
      </div>
      {reading && jumps && <p className="listen-note">{text.tapToReadOn}</p>}
      {!worksOffline && installVoices && (
        <button type="button" className="button button-quiet" onClick={installVoices}>
          {text.installVoices}
        </button>
      )}
    </div>
  );
}
