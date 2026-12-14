import { pickText } from '../i18n/story.js';

/** Where added stops go: before the stop with the ID `before`, or at the end if it is empty. */
export default function PlaceInWalk({ walk, text, storyLanguage, before, onBefore }) {
  return (
    <div className="field">
      <label htmlFor="place-in-walk">{text.placeInWalk}</label>
      <select id="place-in-walk" value={before} onChange={(event) => onBefore(event.target.value)}>
        <option value="">{text.atTheEnd}</option>
        {walk.stops.map((stop, index) => (
          <option key={stop.id} value={stop.id}>
            {text.beforeStop(index + 1, pickText(stop.story, storyLanguage).text.title)}
          </option>
        ))}
      </select>
    </div>
  );
}
