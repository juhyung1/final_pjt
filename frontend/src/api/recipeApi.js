import http from './http'

/**
 * GET /api/recipes — docs/api-contract.md 4장
 * params: { ingredientId?, q?, ownedIds?: number[], page?, size? }
 * 로그인 상태면 서버가 알레르기 필터를 적용한다(allergyFilter, excludedCount).
 */
export function searchRecipes({ ingredientId, q, ownedIds = [], page = 1, size = 20 } = {}, { signal } = {}) {
  const params = { page, size }
  if (ingredientId) params.ingredientId = ingredientId
  if (q) params.q = q
  if (ownedIds.length) params.ownedIds = ownedIds.join(',')
  return http.get('/recipes', { params, signal }).then((r) => r.data)
}

/** GET /api/recipes/{id} — 공개 레시피 상세 + 알레르기 판정 */
export function getRecipe(id, { signal } = {}) {
  return http.get(`/recipes/${id}`, { signal }).then((r) => r.data)
}
