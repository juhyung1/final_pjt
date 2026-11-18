import http from './http'

/** GET /api/ingredients/{id} — docs/api-contract.md 3장 */
export function getIngredient(id, { signal } = {}) {
  return http.get(`/ingredients/${id}`, { signal }).then((r) => r.data)
}

/** GET /api/ingredients?q= — 보유 재료 선택용 자동완성 (최대 20) */
export function searchIngredients(q, { signal } = {}) {
  return http.get('/ingredients', { params: { q }, signal }).then((r) => r.data)
}
