// 팀원1
export default [
  { path: '/map', name: 'map', component: () => import('@/views/season/SeasonMapView.vue'), meta: { title: '제철 지도', nav: 'map' } },
  { path: '/ingredients/:id(\\d+)', name: 'ingredient', component: () => import('@/views/season/IngredientDetailView.vue'), meta: { title: '식재료 상세', nav: 'map' } },
]
