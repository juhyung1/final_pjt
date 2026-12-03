<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import {
  COMMENT_MAX,
  boardLabel,
  createComment,
  deleteComment,
  deletePost,
  formatDateTime,
  getPost,
  listComments,
  updateComment,
} from '@/api/posts'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseConfirm from '@/components/base/BaseConfirm.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import BaseTextarea from '@/components/base/BaseTextarea.vue'
import PostAuthor from '@/components/community/PostAuthor.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useAuthStore } from '@/stores/auth'

// S-24 게시글 상세 (공개, 댓글 쓰기는 회원).
// 수정·삭제 버튼은 서버가 준 mine 으로만 보인다. 익명 글은 작성자 id 가 응답에 없기 때문이다.
const COMMENT_PAGE = 50

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const id = computed(() => route.params.id)

const post = ref(null)
const loading = ref(false)
const error = ref(null)
const notFound = computed(() => error.value?.status === 404)

const comments = ref([])
const commentTotal = ref(0)
const commentsLoading = ref(false)
const commentsError = ref(null)
const hasMoreComments = computed(() => comments.value.length < commentTotal.value)

let seq = 0
async function load() {
  const mySeq = ++seq
  loading.value = true
  error.value = null
  post.value = null
  comments.value = []
  try {
    const data = await getPost(id.value)
    if (mySeq !== seq) return
    post.value = data
    loadComments(true)
  } catch (e) {
    if (mySeq !== seq) return
    error.value = toApiError(e)
  } finally {
    if (mySeq === seq) loading.value = false
  }
}

// 다음 쪽 번호는 "지금까지 받은 개수"로 정한다. 댓글을 지우거나 쓰면 서버 쪽 위치(offset)가 밀리므로,
// 쪽 번호를 따로 들고 있으면 한 개를 건너뛰거나 빈 쪽만 계속 부른다. 겹쳐 받은 댓글은 id 로 한 번만 남긴다.
// 댓글을 쓰거나 고치거나 지우면 commentsVer 를 올린다. 그 사이 받던 댓글 목록 응답은 요청 전 목록(base)을
// 바탕으로 만든 것이라 방금 바꾼 내용을 되돌리므로 버린다("더 보기"를 다시 누르면 지금 목록 기준으로 받는다).
// 버린 것이 첫 목록(reset)이면 기존 댓글을 아예 못 보게 되므로 지금 상태로 첫 목록을 다시 받는다.
let commentsVer = 0
// 목록 응답을 화면에 반영한 횟수. 댓글 등록 중에 목록이 반영됐으면 그 목록에 새 댓글이 이미 들어 있을 수 있다.
let readsDone = 0
async function loadComments(reset = false) {
  const mySeq = seq
  const myVer = reset ? ++commentsVer : commentsVer
  const base = reset ? [] : comments.value
  let reloadFirst = false
  commentsLoading.value = true
  commentsError.value = null
  try {
    const data = await listComments(id.value, {
      page: Math.floor(base.length / COMMENT_PAGE),
      size: COMMENT_PAGE,
    })
    if (mySeq !== seq) return
    if (myVer !== commentsVer) {
      reloadFirst = reset
      return
    }
    const seen = new Set(base.map((c) => c.id))
    comments.value = [...base, ...data.content.filter((c) => !seen.has(c.id))]
    commentTotal.value = data.totalElements ?? comments.value.length
    readsDone++
  } catch (e) {
    if (mySeq !== seq) return
    if (myVer !== commentsVer) {
      reloadFirst = reset
      return
    }
    commentsError.value = toApiError(e)
  } finally {
    if (mySeq === seq) {
      commentsLoading.value = false
      if (reloadFirst) loadComments(true)
    }
  }
}

// --- 글 삭제 ---
const deleteOpen = ref(false)
const deleting = ref(false)
const deleteError = ref('')
async function onDeletePost() {
  const mySeq = seq
  deleting.value = true
  deleteError.value = ''
  try {
    await deletePost(id.value)
    if (mySeq !== seq) return
    deleteOpen.value = false
    router.push({ name: 'CommunityList', query: { board: post.value.boardType } })
  } catch (e) {
    if (mySeq !== seq) return
    deleteError.value = toApiError(e).message
  } finally {
    deleting.value = false
  }
}

// --- 댓글 쓰기 ---
const newComment = ref('')
const commentSaving = ref(false)
const commentError = ref('')
const loginLink = computed(() => ({ path: '/login', query: { redirect: route.fullPath } }))

async function onAddComment() {
  const body = newComment.value
  if (!body.trim()) {
    commentError.value = '댓글을 적어 주세요.'
    return
  }
  const mySeq = seq
  const myReads = readsDone
  commentSaving.value = true
  commentError.value = ''
  try {
    const created = await createComment(id.value, body)
    if (mySeq !== seq) return
    commentsVer++
    if (readsDone !== myReads) {
      // 기다리는 동안 목록이 반영됐으면 새 댓글이 이미 목록·총 개수에 들어 있는지 알 수 없다. 서버 기준으로 다시 받는다.
      loadComments(true)
    } else if (!comments.value.some((c) => c.id === created.id)) {
      // 오래된 순 목록이라 끝까지 불러왔을 때만 바로 붙인다. 아니면 개수만 늘리고 "더 보기"로 본다.
      if (!hasMoreComments.value) comments.value = [...comments.value, created]
      commentTotal.value += 1
    }
    // 등록을 기다리는 동안 더 쓴 내용은 지우지 않는다. 보낸 글과 같을 때만 비운다.
    if (newComment.value === body) newComment.value = ''
  } catch (e) {
    if (mySeq !== seq) return
    const err = toApiError(e)
    commentError.value = err.fieldErrors[0]?.reason ?? err.message
  } finally {
    commentSaving.value = false
  }
}

// --- 댓글 수정·삭제 (본인 댓글만, mine) ---
const editingId = ref(null)
const editBody = ref('')
const editSaving = ref(false)
const editError = ref('')

function startEdit(comment) {
  editingId.value = comment.id
  editBody.value = comment.body
  editError.value = ''
}

async function saveEdit(comment) {
  if (!editBody.value.trim()) {
    editError.value = '댓글을 적어 주세요.'
    return
  }
  const mySeq = seq
  const body = editBody.value
  editSaving.value = true
  editError.value = ''
  try {
    const updated = await updateComment(comment.id, body)
    if (mySeq !== seq) return
    commentsVer++
    comments.value = comments.value.map((c) => (c.id === updated.id ? updated : c))
    // 저장을 기다리는 동안 다른 댓글 수정 칸을 열었거나 같은 칸에 더 썼으면 칸을 닫지 않는다(쓰던 내용을 지우지 않게).
    if (editingId.value === comment.id && editBody.value === body) editingId.value = null
  } catch (e) {
    if (mySeq !== seq || editingId.value !== comment.id) return
    const err = toApiError(e)
    editError.value = err.fieldErrors[0]?.reason ?? err.message
  } finally {
    editSaving.value = false
  }
}

const removeTarget = ref(null)
const removeOpen = ref(false)
const removing = ref(false)
const removeError = ref('')
function askRemove(comment) {
  removeTarget.value = comment
  removeError.value = ''
  removeOpen.value = true
}
async function onRemoveComment() {
  const mySeq = seq
  const target = removeTarget.value
  removing.value = true
  removeError.value = ''
  try {
    await deleteComment(target.id)
    if (mySeq !== seq) return
    commentsVer++
    comments.value = comments.value.filter((c) => c.id !== target.id)
    commentTotal.value = Math.max(0, commentTotal.value - 1)
    removeOpen.value = false
  } catch (e) {
    if (mySeq !== seq) return
    const err = toApiError(e)
    // 이미 지워졌으면 목록에서만 빼고 닫는다.
    if (err.status === 404) {
      commentsVer++
      comments.value = comments.value.filter((c) => c.id !== target.id)
      removeOpen.value = false
    } else {
      removeError.value = err.message
    }
  } finally {
    removing.value = false
  }
}

// 뒤로·앞으로 가기로 다른 글로 옮기면 Vue Router 가 이 화면을 다시 쓴다. 이전 글에 묶인 확인창·입력을 닫고 비운 뒤 새 글을 부른다.
// (확인창이 열린 채 남으면 삭제가 지금 주소의 다른 글로 가고, 진행 중이던 요청 응답은 위 seq 확인으로 버린다.)
// immediate watch 는 선언 순간 돌기 때문에 위의 ref 가 모두 만들어진 뒤인 맨 끝에 둔다.
// 화면을 떠난 뒤 도착한 응답(예: 글 삭제 뒤 목록으로 이동)이 다른 화면에 있는 사용자를 끌고 가지 않게 한다.
onBeforeUnmount(() => {
  seq++
})

function resetPostUi() {
  deleteOpen.value = false
  deleteError.value = ''
  newComment.value = ''
  commentError.value = ''
  editingId.value = null
  editError.value = ''
  removeOpen.value = false
  removeTarget.value = null
  removeError.value = ''
}

watch(
  () => (route.name === 'PostDetail' ? id.value : null),
  (value) => {
    if (value === null) return
    resetPostUi()
    load()
  },
  { immediate: true },
)

const edited = (item) => item.updatedAt && item.createdAt && item.updatedAt !== item.createdAt
</script>

<template>
  <div class="page">
    <nav aria-label="이동">
      <RouterLink :to="{ name: 'CommunityList', query: post ? { board: post.boardType } : {} }">
        ← 목록
      </RouterLink>
    </nav>

    <div v-if="loading" class="page__center"><BaseSpinner size="lg" /></div>

    <LoadError
      v-else-if="notFound"
      message="글을 찾을 수 없어요. 지워졌거나 볼 수 없는 글이에요."
    >
      <BaseButton variant="secondary" @click="router.push({ name: 'CommunityList' })">목록으로</BaseButton>
    </LoadError>

    <LoadError v-else-if="error" :message="error.message" :request-id="error.requestId">
      <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
    </LoadError>

    <template v-else-if="post">
      <article class="post">
        <header class="post__head">
          <p class="post__board">
            {{ boardLabel(post.boardType) }}<template v-if="post.jobRoleName"> · {{ post.jobRoleName }}</template>
          </p>
          <h1 class="post__title">{{ post.title }}</h1>
          <div class="post__meta">
            <PostAuthor :author="post.author" />
            <time :datetime="post.createdAt">{{ formatDateTime(post.createdAt) }}</time>
            <span v-if="edited(post)">(수정됨)</span>
          </div>
        </header>

        <p class="post__body">{{ post.body }}</p>

        <div v-if="post.mine" class="post__actions">
          <BaseButton
            variant="secondary"
            size="sm"
            @click="router.push({ name: 'PostEdit', params: { id: post.id } })"
          >
            수정
          </BaseButton>
          <BaseButton variant="danger" size="sm" @click="deleteOpen = true">삭제</BaseButton>
        </div>
      </article>

      <section class="comments" aria-labelledby="comments-title">
        <h2 id="comments-title" class="comments__title">댓글 {{ commentTotal }}</h2>

        <LoadError
          v-if="commentsError"
          :message="commentsError.message"
          :request-id="commentsError.requestId"
        >
          <BaseButton variant="secondary" size="sm" @click="loadComments(true)">다시 시도</BaseButton>
        </LoadError>

        <p v-else-if="!commentsLoading && comments.length === 0" class="comments__empty">
          첫 댓글을 남겨 보세요.
        </p>

        <ul v-if="comments.length" class="comments__list">
          <li v-for="comment in comments" :key="comment.id" class="comment">
            <div class="comment__meta">
              <PostAuthor :author="comment.author" />
              <time :datetime="comment.createdAt">{{ formatDateTime(comment.createdAt) }}</time>
              <span v-if="edited(comment)">(수정됨)</span>
            </div>

            <form v-if="editingId === comment.id" class="comment__edit" @submit.prevent="saveEdit(comment)">
              <BaseTextarea
                v-model="editBody"
                label="댓글 수정"
                rows="3"
                :maxlength="COMMENT_MAX"
                :error="editError"
              />
              <div class="comment__actions">
                <BaseButton type="submit" size="sm" :loading="editSaving">저장</BaseButton>
                <BaseButton variant="ghost" size="sm" :disabled="editSaving" @click="editingId = null">
                  취소
                </BaseButton>
              </div>
            </form>
            <template v-else>
              <p class="comment__body">{{ comment.body }}</p>
              <div v-if="comment.mine" class="comment__actions">
                <BaseButton variant="ghost" size="sm" @click="startEdit(comment)">수정</BaseButton>
                <BaseButton variant="ghost" size="sm" @click="askRemove(comment)">삭제</BaseButton>
              </div>
            </template>
          </li>
        </ul>

        <div v-if="commentsLoading" class="page__center"><BaseSpinner /></div>
        <BaseButton
          v-else-if="hasMoreComments && !commentsError"
          variant="secondary"
          size="sm"
          @click="loadComments()"
        >
          댓글 더 보기
        </BaseButton>

        <form v-if="auth.isLoggedIn" class="comments__form" @submit.prevent="onAddComment">
          <BaseTextarea
            v-model="newComment"
            label="댓글 쓰기"
            rows="3"
            :maxlength="COMMENT_MAX"
            :hint="`${newComment.length} / ${COMMENT_MAX}`"
            :error="commentError"
          />
          <BaseButton type="submit" :loading="commentSaving">댓글 등록</BaseButton>
        </form>
        <p v-else class="comments__login">
          <RouterLink :to="loginLink">로그인</RouterLink>하면 댓글을 쓸 수 있어요.
        </p>
      </section>
    </template>

    <BaseConfirm
      v-model="deleteOpen"
      title="글을 지울까요?"
      message="댓글도 함께 지워지고 되돌릴 수 없어요."
      confirm-label="삭제"
      danger
      :loading="deleting"
      :error="deleteError"
      @confirm="onDeletePost"
    />
    <BaseConfirm
      v-model="removeOpen"
      title="댓글을 지울까요?"
      message="지운 댓글은 되돌릴 수 없어요."
      confirm-label="삭제"
      danger
      :loading="removing"
      :error="removeError"
      @confirm="onRemoveComment"
    />
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.page__center {
  display: flex;
  justify-content: center;
  padding: var(--space-6);
}

.post {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-5) var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.post__head {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding-bottom: var(--space-3);
  border-bottom: 1px solid var(--color-border);
}

.post__board {
  font-size: var(--font-size-sm);
  color: var(--color-primary-600);
}

.post__title {
  overflow-wrap: anywhere;
}

.post__meta,
.comment__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1) var(--space-3);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

/* 줄바꿈을 그대로 보인다. 본문은 글자로만 그리므로(v-html 아님) 스크립트가 실행되지 않는다. */
.post__body,
.comment__body {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.post__actions,
.comment__actions {
  display: flex;
  gap: var(--space-2);
}

.post__actions {
  justify-content: flex-end;
}

.comments {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.comments__title {
  font-size: var(--font-size-md);
}

.comments__empty,
.comments__login {
  color: var(--color-text-muted);
}

.comments__list {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
}

.comment {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding: var(--space-3) 0;
  border-bottom: 1px solid var(--color-border);
}

.comment__edit,
.comments__form {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: var(--space-2);
}

.comment__edit > :first-child,
.comments__form > :first-child {
  align-self: stretch;
}
</style>
