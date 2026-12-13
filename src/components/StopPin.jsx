import { Pictogram } from './icons.jsx';

/** A doorway-shaped pin. The selected one is larger, filled, ringed and has a pointer. */
export default function StopPin({ stop, number, selected, text, language, onSelect }) {
  const label = [text.stop(number), stop.story[language].title, text.category[stop.category]];

  return (
    <button
      type="button"
      id={`pin-${stop.id}`}
      className="pin"
      aria-label={label.join(', ')}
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
