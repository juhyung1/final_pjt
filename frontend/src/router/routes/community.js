// 커뮤니티 게시글·댓글 (docs/api-contract.md 8장)
const PostForm = () => import('@/views/community/PostFormView.vue')

export default [
  { path: '/board', name: 'board', component: () => import('@/views/community/BoardListView.vue'), meta: { title: '커뮤니티' } },
  { path: '/posts/new', name: 'post-new', component: PostForm, meta: { title: '글쓰기', requiresAuth: true } },
  { path: '/posts/:id', name: 'post', component: () => import('@/views/community/PostDetailView.vue'), meta: { title: '게시글' } },
  { path: '/posts/:id/edit', name: 'post-edit', component: PostForm, meta: { title: '게시글 수정', requiresAuth: true } },
]
