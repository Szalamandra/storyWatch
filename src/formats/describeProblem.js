// Parts of the path that only exist in the file and mean nothing to a reader.
const QUIET = new Set(['walk', 'story', 'text', 'geometry', 'location', 'externalIds', 'library', 'base']);

/** Turns { path, code } into a sentence such as "Stop 3 → Hungarian → title: missing". */
export function describeProblem({ path, code, values }, text) {
  const reason = text.problem[code];
  const words = typeof reason === 'function' ? reason(values) : reason;
  const place = describePath(path, text);
  return place ? `${place}: ${words}` : words;
}

function describePath(path, text) {
  const parts = [];
  path.forEach((key, index) => {
    const next = path[index + 1];
    const isList = typeof next === 'number';
    if (typeof key === 'number') return;
    if (key === 'stops' && isList) parts.push(text.stop(next + 1));
    else if (key === 'walks' && isList) parts.push(text.problemPlace.walk(next + 1));
    else if (key === 'styles' && isList) parts.push(text.problemPlace.style(next + 1));
    else if (key === 'areas' && isList) parts.push(text.problemPlace.area(next + 1));
    else if (key === 'stopIds' && isList) parts.push(text.stop(next + 1));
    else if (key === 'sources' && isList) parts.push(text.problemPlace.source(next + 1));
    else if (key === 'coordinates' && isList && path.includes('route')) parts.push(text.problemPlace.point(next + 1));
    else if (!QUIET.has(key) || index === path.length - 1) parts.push(text.field[key] ?? key);
  });
  return parts.join(' → ');
}
