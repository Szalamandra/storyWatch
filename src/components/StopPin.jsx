import { pickText } from '../i18n/story.js';
import { Pictogram } from './icons.jsx';

/** A doorway-shaped pin. The selected one is larger, filled, ringed and has a pointer. */
export default function StopPin({ stop, number, selected, text, storyLanguage, onSelect }) {
  const title = pickText(stop.story, storyLanguage).text.title;

  return (
    <button
      type="button"
      id={`pin-${stop.id}`}
      className="pin"
      aria-label={[text.stop(number), title, text.category[stop.category]].join(', ')}
      aria-pressed={selected}
      onClick={() => onSelect(stop.id)}
    >
      <span className={selected ? 'arch arch-selected' : 'arch'}>
        <Pictogram category={stop.category} />
        <span className="arch-number">{number}</span>
      </span>
    </button>
  );
}
