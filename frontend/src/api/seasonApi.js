import http from './http'

/** GET /api/seasons?month= — docs/api-contract.md 3장 */
export function getSeasons(month, { signal } = {}) {
  return http.get('/seasons', { params: { month }, signal }).then((r) => r.data)
}
