/**
 * Municipality seats of Kosovo placed on the region map in src/data/kosovoRegions.ts (612 × 696 SVG units, y down),
 * keyed by the city slug the API uses (citySlug of the English name, see backend/src/data/kosovoLocations.ts).
 * Projected from latitude/longitude with Web Mercator fitted to the map's outline; every point was checked to fall
 * inside its own region. North Mitrovica, Zveçan and Hani i Elezit are nudged a few units so markers do not overlap.
 */
export type KosovoCityPoint = { slug: string; name: string; region: string; x: number; y: number }

export const KOSOVO_CITY_POINTS: KosovoCityPoint[] = [
  { slug: 'pristina', name: 'Prishtinë', region: 'prishtine', x: 394.5, y: 274.0 },
  { slug: 'prizren', name: 'Prizren', region: 'prizren', x: 255.2, y: 497.0 },
  { slug: 'peja', name: 'Pejë', region: 'peje', x: 107.6, y: 275.8 },
  { slug: 'gjakova', name: 'Gjakovë', region: 'gjakove', x: 154.1, y: 414.5 },
  { slug: 'ferizaj', name: 'Ferizaj', region: 'ferizaj', x: 391.2, y: 419.5 },
  { slug: 'gjilan', name: 'Gjilan', region: 'gjilan', x: 494.0, y: 373.2 },
  { slug: 'mitrovica', name: 'Mitrovicë', region: 'mitrovice', x: 296.7, y: 163.9 },
  { slug: 'decan', name: 'Deçan', region: 'gjakove', x: 107.3, y: 335.1 },
  { slug: 'gllogoc', name: 'Drenas', region: 'prishtine', x: 305.6, y: 291.6 },
  { slug: 'dragash', name: 'Dragash', region: 'prizren', x: 226.9, y: 571.8 },
  { slug: 'istog', name: 'Istog', region: 'peje', x: 172.6, y: 215.1 },
  { slug: 'kacanik', name: 'Kaçanik', region: 'ferizaj', x: 425.2, y: 488.1 },
  { slug: 'klina', name: 'Klinë', region: 'peje', x: 202.2, y: 294.5 },
  { slug: 'fushe-kosove', name: 'Fushë Kosovë', region: 'prishtine', x: 371.8, y: 286.3 },
  { slug: 'kamenica', name: 'Kamenicë', region: 'gjilan', x: 530.3, y: 316.2 },
  { slug: 'leposaviq', name: 'Leposaviq', region: 'mitrovice', x: 275.8, y: 53.3 },
  { slug: 'lipjan', name: 'Lipjan', region: 'prishtine', x: 381.5, y: 344.3 },
  { slug: 'novoberda', name: 'Novobërdë', region: 'prishtine', x: 482.2, y: 298.5 },
  { slug: 'obiliq', name: 'Obiliq', region: 'prishtine', x: 363.4, y: 262.0 },
  { slug: 'rahovec', name: 'Rahovec', region: 'gjakove', x: 227.4, y: 405.1 },
  { slug: 'podujeva', name: 'Podujevë', region: 'prishtine', x: 403.6, y: 150.2 },
  { slug: 'skenderaj', name: 'Skënderaj', region: 'mitrovice', x: 271.5, y: 236.5 },
  { slug: 'shtime', name: 'Shtime', region: 'ferizaj', x: 353.4, y: 388.3 },
  { slug: 'shterpce', name: 'Shtërpcë', region: 'ferizaj', x: 349.3, y: 484.4 },
  { slug: 'suhareka', name: 'Suharekë', region: 'prizren', x: 283.2, y: 425.3 },
  { slug: 'viti', name: 'Viti', region: 'gjilan', x: 457.6, y: 443.8 },
  { slug: 'vushtrri', name: 'Vushtrri', region: 'mitrovice', x: 329.7, y: 194.0 },
  { slug: 'zubin-potok', name: 'Zubin Potok', region: 'mitrovice', x: 238.8, y: 148.3 },
  { slug: 'zvecan', name: 'Zveçan', region: 'mitrovice', x: 283.0, y: 149.0 },
  { slug: 'malisheva', name: 'Malishevë', region: 'prizren', x: 257.2, y: 363.9 },
  { slug: 'junik', name: 'Junik', region: 'gjakove', x: 103.9, y: 367.0 },
  { slug: 'mamusha', name: 'Mamushë', region: 'prizren', x: 251.1, y: 441.8 },
  { slug: 'hani-i-elezit', name: 'Hani i Elezit', region: 'ferizaj', x: 436.0, y: 523.0 },
  { slug: 'gracanica', name: 'Graçanicë', region: 'prishtine', x: 403.6, y: 305.3 },
  { slug: 'ranillug', name: 'Ranillug', region: 'gjilan', x: 536.3, y: 359.1 },
  { slug: 'partesh', name: 'Partesh', region: 'gjilan', x: 482.3, y: 403.8 },
  { slug: 'kllokot', name: 'Kllokot', region: 'gjilan', x: 464.5, y: 420.6 },
  { slug: 'north-mitrovica', name: 'Mitrovicë e Veriut', region: 'mitrovice', x: 300.0, y: 154.0 },
]

const normalize = (value: string) => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '')
const bySlug = new Map(KOSOVO_CITY_POINTS.map((point) => [point.slug, point]))
const byName = new Map(KOSOVO_CITY_POINTS.map((point) => [normalize(point.name), point]))

/** Finds a city's point by slug, falling back to its Albanian name (for cities seeded under another slug). */
export function kosovoCityPoint(slug: string, nameSq?: string): KosovoCityPoint | undefined {
  return bySlug.get(slug) ?? (nameSq ? byName.get(normalize(nameSq)) : undefined)
}
