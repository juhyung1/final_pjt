// 팀원1
const Placeholder = () => import('@/views/PlaceholderView.vue')

export default [
  { path: '/recipes', name: 'recipes', component: Placeholder, meta: { title: '레시피' } },
  { path: '/recipes/:id', name: 'recipe', component: Placeholder, meta: { title: '레시피 상세' } },
  { path: '/me/recipes', name: 'my-recipes', component: Placeholder, meta: { title: '내 레시피북', requiresAuth: true } },
  { path: '/me/recipes/new', name: 'my-recipe-new', component: Placeholder, meta: { title: '새 레시피', requiresAuth: true } },
  { path: '/me/recipes/:id', name: 'my-recipe', component: Placeholder, meta: { title: '내 레시피', requiresAuth: true } },
]
