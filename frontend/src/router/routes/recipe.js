// 팀원1 — 레시피 조회·추천(4장), 내 레시피북(5장)
const RecipeForm = () => import('@/views/recipe/MyRecipeFormView.vue')

export default [
  { path: '/recipes', name: 'recipes', component: () => import('@/views/recipe/RecipeListView.vue'), meta: { title: '레시피', nav: 'recipes' } },
  { path: '/recipes/:id(\\d+)', name: 'recipe', component: () => import('@/views/recipe/RecipeDetailView.vue'), meta: { title: '레시피 상세', nav: 'recipes' } },
  { path: '/me/recipes', name: 'my-recipes', component: () => import('@/views/recipe/MyRecipeListView.vue'), meta: { title: '내 레시피북', nav: 'my-recipes', requiresAuth: true } },
  { path: '/me/recipes/new', name: 'my-recipe-new', component: RecipeForm, meta: { title: '새 레시피', nav: 'my-recipes', requiresAuth: true } },
  { path: '/me/recipes/:id(\\d+)', name: 'my-recipe', component: () => import('@/views/recipe/MyRecipeDetailView.vue'), meta: { title: '내 레시피', nav: 'my-recipes', requiresAuth: true } },
  { path: '/me/recipes/:id(\\d+)/edit', name: 'my-recipe-edit', component: RecipeForm, meta: { title: '레시피 수정', nav: 'my-recipes', requiresAuth: true } },
]
