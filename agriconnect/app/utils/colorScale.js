/**
 * Returns a colour string for a given NDVI value (-1 → 1).
 * Maps low values to red/brown and high values to deep green.
 */
export function getNDVIColor(value) {
  const v = Math.min(Math.max(Number(value) || 0, -1), 1);
  if (v < 0)   return '#8c510a'; // bare / very stressed
  if (v < 0.1) return '#d8b365'; // sparse
  if (v < 0.2) return '#f6e8c3'; // low vigor
  if (v < 0.3) return '#a6d96a'; // moderate
  if (v < 0.5) return '#1a9641'; // healthy
  return '#00441b';              // very dense canopy
}
