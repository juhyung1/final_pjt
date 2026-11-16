// 팀원2
const Placeholder = () => import('@/views/PlaceholderView.vue')

export default [
  { path: '/board', name: 'board', component: Placeholder, meta: { title: '커뮤니티' } },
  { path: '/posts/new', name: 'post-new', component: Placeholder, meta: { title: '글쓰기', requiresAuth: true } },
  { path: '/posts/:id', name: 'post', component: Placeholder, meta: { title: '게시글' } },
  { path: '/posts/:id/edit', name: 'post-edit', component: Placeholder, meta: { title: '게시글 수정', requiresAuth: true } },
]
