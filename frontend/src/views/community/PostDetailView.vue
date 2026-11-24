<script setup>
/**
 * 게시글 상세 + 댓글
 * - 작성자: 수정·삭제(한 번 더 눌러 확정). 운영자: 삭제
 * - 댓글: 오래된순, 더 보기. 로그인하면 작성, 내 댓글은 수정·삭제(운영자는 삭제)
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { createComment, deleteComment, deletePost, getComments, getPost, updateComment } from '@/api/postApi'
import { useAuthStore } from '@/stores/auth'
import { CATEGORY_LABEL, fullTime } from '@/utils/community'
import LoadError from '@/components/common/LoadError.vue'

const COMMENT_SIZE = 50

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const post = ref(null)
const loading = ref(false)
const errorMessage = ref('')
const notFound = ref(false)
const actionError = ref('')

const confirmingDelete = ref(false)
const deleting = ref(false)
let confirmTimer = null

const comments = ref([])
const commentTotal = ref(0)
const commentPage = ref(1)
const commentsLoading = ref(false)

const draft = ref('')
const posting = ref(false)
const commentError = ref('')

const editingId = ref(null)
const editText = ref('')
const savingEdit = ref(false)
const confirmingCommentId = ref(null)

const canDeletePost = computed(() => post.value && (post.value.mine || auth.isAdmin))
const edited = computed(() => post.value && post.value.updatedAt !== post.value.createdAt)

async function load(id) {
  loading.value = true
  errorMessage.value = ''
  notFound.value = false
  actionError.value = ''
  confirmingDelete.value = false
  editingId.value = null
  try {
    post.value = await getPost(id)
  } catch (e) {
    post.value = null
    notFound.value = e.apiError?.status === 404
    errorMessage.value = e.apiError?.message ?? '불러오지 못했습니다.'
  } finally {
    loading.value = false
  }
  if (post.value) loadComments(1)
}

async function loadComments(p) {
  commentsLoading.value = true
  try {
    const data = await getComments(post.value.postId, { page: p, size: COMMENT_SIZE })
    comments.value = p === 1 ? data.items : [...comments.value, ...data.items]
    commentTotal.value = data.totalCount
    commentPage.value = p
  } catch (e) {
    commentError.value = e.apiError?.message ?? '댓글을 불러오지 못했습니다.'
  } finally {
    commentsLoading.value = false
  }
}

async function onDeletePost() {
  if (!confirmingDelete.value) {
    confirmingDelete.value = true
    clearTimeout(confirmTimer)
    confirmTimer = setTimeout(() => (confirmingDelete.value = false), 5000)
    return
  }
  deleting.value = true
  try {
    const challengeId = post.value.challenge?.challengeId
    await deletePost(post.value.postId)
    router.replace(challengeId ? { name: 'challenge', params: { id: challengeId } } : { name: 'board' })
  } catch (e) {
    actionError.value = e.apiError?.message ?? '삭제하지 못했습니다.'
    confirmingDelete.value = false
  } finally {
    deleting.value = false
  }
}

async function submitComment() {
  const text = draft.value.trim()
  if (!text) return
  posting.value = true
  commentError.value = ''
  try {
    const c = await createComment(post.value.postId, text)
    draft.value = ''
    commentTotal.value += 1
    post.value = { ...post.value, commentCount: post.value.commentCount + 1 }
    // 마지막 페이지까지 불러와 있으면 바로 붙이고, 아니면 '더 보기'로 이어서 보게 둔다
    if (comments.value.length === commentTotal.value - 1) comments.value = [...comments.value, c]
  } catch (e) {
    commentError.value = e.apiError?.fieldErrors?.[0]?.reason
      ? `댓글은 ${e.apiError.fieldErrors[0].reason}로 입력해 주세요.`
      : (e.apiError?.message ?? '댓글을 남기지 못했습니다.')
  } finally {
    posting.value = false
  }
}

function startEdit(c) {
  editingId.value = c.commentId
  editText.value = c.content
  confirmingCommentId.value = null
}

async function saveEdit(c) {
  const text = editText.value.trim()
  if (!text) return
  savingEdit.value = true
  commentError.value = ''
  try {
    const updated = await updateComment(c.commentId, text)
    comments.value = comments.value.map((x) => (x.commentId === c.commentId ? updated : x))
    editingId.value = null
  } catch (e) {
    commentError.value = e.apiError?.message ?? '댓글을 수정하지 못했습니다.'
  } finally {
    savingEdit.value = false
  }
}

async function onDeleteComment(c) {
  if (confirmingCommentId.value !== c.commentId) {
    confirmingCommentId.value = c.commentId
    return
  }
  commentError.value = ''
  try {
    await deleteComment(c.commentId)
    comments.value = comments.value.filter((x) => x.commentId !== c.commentId)
    commentTotal.value -= 1
    post.value = { ...post.value, commentCount: Math.max(0, post.value.commentCount - 1) }
  } catch (e) {
    commentError.value = e.apiError?.message ?? '댓글을 삭제하지 못했습니다.'
  } finally {
    confirmingCommentId.value = null
  }
}

watch([() => route.params.id, () => auth.user?.userId], ([id]) => id && load(id), { immediate: true })
onBeforeUnmount(() => clearTimeout(confirmTimer))
</script>

<template>
  <section class="wrap">
    <p class="crumb"><RouterLink :to="{ name: 'board' }">← 커뮤니티</RouterLink></p>

    <p v-if="loading && !post" class="muted">불러오는 중…</p>
    <LoadError
      v-else-if="errorMessage"
      :message="notFound ? '없는 글이거나 삭제된 글입니다.' : errorMessage"
      :retry="!notFound"
      @retry="load(route.params.id)"
    />

    <template v-else-if="post">
      <article>
        <header class="post-head">
          <span class="cat" :class="`is-${post.category.toLowerCase()}`">{{ CATEGORY_LABEL[post.category] }}</span>
          <h1>{{ post.title }}</h1>
          <p class="meta muted small">
            <RouterLink v-if="!post.author.withdrawn" :to="{ name: 'member', params: { id: post.author.userId } }">
              {{ post.author.nickname }}
            </RouterLink>
            <span v-else class="gone">{{ post.author.nickname }}</span>
            · {{ fullTime(post.createdAt) }}<span v-if="edited"> (수정됨)</span>
          </p>
          <p v-if="post.challenge" class="linked small">
            🏅 <RouterLink :to="{ name: 'challenge', params: { id: post.challenge.challengeId } }">{{ post.challenge.title }}</RouterLink>
            인증 후기
          </p>
        </header>

        <div class="content">{{ post.content }}</div>

        <div v-if="post.mine || canDeletePost" class="actions">
          <RouterLink v-if="post.mine" :to="{ name: 'post-edit', params: { id: post.postId } }" class="button">수정</RouterLink>
          <button v-if="canDeletePost" type="button" :class="{ danger: confirmingDelete }" :disabled="deleting" @click="onDeletePost">
            {{ deleting ? '삭제 중…' : confirmingDelete ? '한 번 더 누르면 삭제' : '삭제' }}
          </button>
        </div>
        <p v-if="confirmingDelete" class="muted small">댓글도 함께 지워져요.{{ post.challenge ? ' 챌린지 달성도에서도 빠집니다.' : '' }}</p>
        <p v-if="actionError" class="error small">{{ actionError }}</p>
      </article>

      <section class="comments" aria-labelledby="comments-title">
        <h2 id="comments-title">댓글 <span class="muted">{{ commentTotal }}</span></h2>

        <ul class="comment-list">
          <li v-for="c in comments" :key="c.commentId">
            <div class="c-head small">
              <RouterLink v-if="!c.author.withdrawn" :to="{ name: 'member', params: { id: c.author.userId } }" class="c-author">
                {{ c.author.nickname }}
              </RouterLink>
              <span v-else class="gone">{{ c.author.nickname }}</span>
              <span class="muted">{{ fullTime(c.createdAt) }}<span v-if="c.updatedAt !== c.createdAt"> (수정됨)</span></span>
              <span v-if="editingId !== c.commentId" class="c-actions">
                <button v-if="c.mine" type="button" class="link-button" @click="startEdit(c)">수정</button>
                <button
                  v-if="c.mine || auth.isAdmin"
                  type="button"
                  class="link-button"
                  :class="{ 'is-danger': confirmingCommentId === c.commentId }"
                  @click="onDeleteComment(c)"
                >
                  {{ confirmingCommentId === c.commentId ? '한 번 더 누르면 삭제' : '삭제' }}
                </button>
              </span>
            </div>
            <form v-if="editingId === c.commentId" class="c-edit" @submit.prevent="saveEdit(c)">
              <textarea v-model="editText" rows="3" maxlength="1000" aria-label="댓글 수정" />
              <div class="c-edit-actions">
                <button type="button" @click="editingId = null">취소</button>
                <button type="submit" class="primary" :disabled="savingEdit || !editText.trim()">저장</button>
              </div>
            </form>
            <p v-else class="c-body">{{ c.content }}</p>
          </li>
        </ul>
        <p v-if="!commentsLoading && commentTotal === 0" class="muted">첫 댓글을 남겨 보세요.</p>
        <button v-if="comments.length < commentTotal" type="button" :disabled="commentsLoading" @click="loadComments(commentPage + 1)">
          {{ commentsLoading ? '불러오는 중…' : '댓글 더 보기' }}
        </button>

        <p v-if="commentError" class="error small">{{ commentError }}</p>

        <form v-if="auth.isLoggedIn" class="c-new" @submit.prevent="submitComment">
          <textarea v-model="draft" rows="3" maxlength="1000" placeholder="댓글을 입력하세요" aria-label="댓글 입력" />
          <div class="c-edit-actions">
            <small class="muted">{{ draft.length }} / 1000</small>
            <button type="submit" class="primary" :disabled="posting || !draft.trim()">{{ posting ? '등록 중…' : '댓글 등록' }}</button>
          </div>
        </form>
        <p v-else class="muted small">
          <RouterLink :to="{ name: 'login', query: { redirect: route.fullPath } }">로그인</RouterLink>하면 댓글을 남길 수 있어요.
        </p>
      </section>
    </template>
  </section>
</template>

<style scoped>
.wrap {
  max-width: 760px;
  margin-inline: auto; /* 넓은 화면에서 왼쪽에 붙지 않게 가운데로 */
}
.crumb {
  margin: 0 0 0.5rem;
  font-size: 0.9rem;
}
.post-head {
  padding-bottom: 0.75rem;
  border-bottom: 1px solid var(--line);
}
.post-head h1 {
  margin: 0.4rem 0 0.25rem;
}
.post-head p {
  margin: 0.2rem 0;
}
.cat {
  padding: 0.05rem 0.5rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
  background: var(--surface-2);
  color: var(--muted);
}
.cat.is-review {
  border: 1px solid var(--accent);
  background: none;
  color: var(--accent);
}
.gone {
  font-style: italic;
}
.content {
  min-height: 6rem;
  padding: 1.25rem 0;
  line-height: 1.7;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.actions {
  display: flex;
  gap: 0.5rem;
}
.button {
  display: inline-block;
  padding: 0.45rem 0.9rem;
  border: 1px solid var(--line);
  border-radius: 8px;
  text-decoration: none;
}
.primary {
  border-color: var(--accent);
  background: var(--accent);
  color: #fff;
}
.primary:disabled {
  opacity: 0.6;
}
.danger {
  border-color: var(--danger);
  background: var(--danger);
  color: #fff;
}
.comments {
  margin-top: 2rem;
  padding-top: 1rem;
  border-top: 1px solid var(--line);
}
.comments h2 {
  font-size: 1.1rem;
}
.comment-list {
  margin: 0 0 0.75rem;
  padding: 0;
  list-style: none;
}
.comment-list li {
  padding: 0.6rem 0;
  border-bottom: 1px dashed var(--line);
}
.c-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.5rem;
}
.c-author {
  font-weight: 600;
}
.c-actions {
  display: flex;
  gap: 0.5rem;
  margin-left: auto;
}
.is-danger {
  color: var(--danger);
}
.c-body {
  margin: 0.3rem 0 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.c-edit,
.c-new {
  display: grid;
  gap: 0.4rem;
  margin-top: 0.4rem;
}
.c-new {
  margin-top: 1rem;
}
.c-edit textarea,
.c-new textarea {
  width: 100%;
  resize: vertical;
}
.c-edit-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.5rem;
}
.c-edit-actions small {
  margin-right: auto;
}
.small {
  font-size: 0.82rem;
}
</style>
