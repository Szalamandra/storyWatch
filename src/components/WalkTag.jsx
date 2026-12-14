/** `Sample` for made-up walks, `Draft` while any stop has not been reviewed. */
export default function WalkTag({ walk, text }) {
  if (walk.illustrative) return <span className="tag">{text.sample}</span>;
  if (walk.stops.some((stop) => stop.reviewStatus === 'draft')) return <span className="tag">{text.draft}</span>;
  return null;
}
