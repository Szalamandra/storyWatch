import { pickText } from '../i18n/story.js';
import { Pictogram, SearchIcon } from './icons.jsx';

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

/**
 * A stop beside the walk: smaller and without a number. A draft is lighter and has a dashed outline,
 * and its label says so, so the difference does not rest on colour alone.
 */
export function OtherPin({ stop, selected, text, storyLanguage, onSelect }) {
  const title = pickText(stop.story, storyLanguage).text.title;
  const draft = stop.reviewStatus === 'draft';
  const label = [title, text.category[stop.category], text.notInWalk, ...(draft ? [text.draft] : [])];

  return (
    <button
      type="button"
      id={`other-${stop.id}`}
      className="other-pin"
      aria-label={label.join(', ')}
      aria-pressed={selected}
      onClick={() => onSelect(stop.id)}
    >
      <span className={['arch', 'arch-other', draft && 'arch-draft', selected && 'arch-selected'].filter(Boolean).join(' ')}>
        <Pictogram category={stop.category} />
      </span>
    </button>
  );
}

/**
 * A place found on Wikipedia, which is not a stop: round instead of a doorway, small, with a dashed
 * outline and a magnifier. The selected one is larger, filled and ringed, like a selected stop.
 */
export function FoundPin({ id, name, selected, text, onSelect }) {
  return (
    <button
      type="button"
      id={`found-${id}`}
      className="found-pin"
      aria-label={text.foundPin(name.text)}
      aria-pressed={selected}
      onClick={() => onSelect(id)}
    >
      <FoundMark selected={selected} />
    </button>
  );
}

/** The mark of a found place, also beside it in the list. */
export function FoundMark({ selected = false }) {
  return (
    <span className={selected ? 'found-mark found-mark-selected' : 'found-mark'} aria-hidden="true">
      <SearchIcon />
    </span>
  );
}
