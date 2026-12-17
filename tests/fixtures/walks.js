// Small made-up walks for the tests. Every place and text is invented.
const stop = (id, name, coordinates, more = {}) => ({
  id,
  category: 'residential',
  location: { type: 'Point', coordinates },
  visitMinutes: 5,
  reviewStatus: 'draft',
  story: {
    en: { title: `Test ${name}`, whatToLookFor: 'A made-up detail. It is not real.', whyItMatters: 'A made-up reason.' },
    hu: { title: `Próba ${name}`, whatToLookFor: 'Kitalált részlet. Nem valódi.', whyItMatters: 'Kitalált ok.' },
  },
  sources: [
    { id: 's1', title: 'Placeholder source', url: 'https://example.org/test', language: 'en', accessedOn: '2026-12-14', supports: ['whatToLookFor'] },
  ],
  ...more,
});

export const corner = () => stop('test-corner', 'corner', [19.0301, 47.4982]);
export const square = () => stop('test-square', 'square', [19.0322, 47.4969], { category: 'square' });
export const church = () => stop('test-church', 'church', [19.0345, 47.4958], { category: 'church' });
export const park = () => stop('test-park', 'park', [19.0334, 47.4975], { category: 'park' });

export function walkFile({ id = 'test-walk', title = { en: 'Test walk', hu: 'Próbaséta' }, stops = [corner(), square()], ...more } = {}) {
  return {
    format: 'storywatch.walk',
    schemaVersion: 1,
    illustrative: false,
    walk: {
      id,
      title,
      subtitle: { en: 'Made up for a test', hu: 'Kitalálva egy próbához' },
      shape: 'point-to-point',
      overview: {
        origin: 'authored',
        text: {
          en: { connection: 'Made up.', styles: 'Made up.', people: 'Made up.' },
          hu: { connection: 'Kitalált.', styles: 'Kitalált.', people: 'Kitalált.' },
        },
        sources: [],
      },
      route: {
        origin: 'authored',
        geometry: { type: 'LineString', coordinates: [[19.0301, 47.4982], [19.0322, 47.4969]] },
      },
      stops,
      ...more,
    },
  };
}
