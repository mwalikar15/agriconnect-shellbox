// Shared helper for building fetch() URLs that need the basePath prefix.
// next/link and useRouter() apply basePath automatically, but raw fetch() does not.
// Import this wherever you use fetch('/api/...') or fetch('/public-file.json').

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || '';

/**
 * Prepend the basePath to any internal path.
 * @param {string} path  e.g. '/api/agro/alerts?lat=...'
 * @returns {string}     e.g. '/farmx/api/agro/alerts?lat=...'
 */
export function withBase(path) {
  return `${BASE_PATH}${path}`;
}
