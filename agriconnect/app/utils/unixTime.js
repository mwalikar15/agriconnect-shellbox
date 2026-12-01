/**
 * Returns { start, end } unix timestamps (seconds) for a rolling window.
 * @param {number} days - How many days back to search. Default 30.
 */
export function getUnixTimeRange(days = 30) {
  const now = Math.floor(Date.now() / 1000);
  const start = now - days * 24 * 60 * 60;
  return { start, end: now };
}
