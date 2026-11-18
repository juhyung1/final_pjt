import http from './http'

/** 내 레시피북 — docs/api-contract.md 5장 (전부 로그인 필요) */

export function getMyRecipes({ page = 1, size = 20 } = {}) {
  return http.get('/me/recipes', { params: { page, size } }).then((r) => r.data)
}

export function getMyRecipe(id, { signal } = {}) {
  return http.get(`/me/recipes/${id}`, { signal }).then((r) => r.data)
}

/** 공개 레시피(또는 내 레시피)를 내 레시피북으로 복사 → RecipeDetail */
export function copyToMyRecipes(sourceRecipeId) {
  return http.post('/me/recipes', { sourceRecipeId }).then((r) => r.data)
}

/** form: { title, servingsText, imageUrl, tip, ingredients: [{name, amount, ingredientId, required}], steps: [{description}] } */
export function createMyRecipe(form) {
  return http.post('/me/recipes', form).then((r) => r.data)
}

export function updateMyRecipe(id, form) {
  return http.put(`/me/recipes/${id}`, form).then((r) => r.data)
}

export function deleteMyRecipe(id) {
  return http.delete(`/me/recipes/${id}`)
}
