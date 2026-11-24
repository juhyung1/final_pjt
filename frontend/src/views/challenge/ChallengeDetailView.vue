<script setup>
/**
 * 챌린지 상세
 * - 진행 중이면 참여 버튼(비로그인은 로그인으로), 참여 중이면 내 달성도 막대 + 인증 후기 쓰기
 * - 달성도 = 참여 이후·기간 내 연결 후기의 서로 다른 날짜 수 (같은 날 여러 건은 1회)
 * - 인증 후기 목록(최신순, 더 보기)
 * - 운영자: 삭제(한 번 더 눌러 확정)
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { deleteChallenge, getChallenge, getChallengePosts, getMyProgress, joinChallenge } from '@/api/challengeApi'
import { useAuthStore } from '@/stores/auth'
import CoverImage from '@/components/common/CoverImage.vue'
import { STATUS_LABEL, daysLeft, monthMark, shortDate } from '@/utils/challenge'
import LoadError from '@/components/common/LoadError.vue'

const POSTS_SIZE = 10

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const challenge = ref(null)
const progress = ref(null)
const loading = ref(false)
const errorMessage = ref('')
const notFound = ref(false)

const joining = ref(false)
const actionError = ref('')

const posts = ref([])
const postsTotal = ref(0)
const postsPage = ref(1)
const postsLoading = ref(false)

const confirmingDelete = ref(false)
const deleting = ref(false)
let confirmTimer = null

const percent = computed(() =>
  progress.value ? Math.min(100, Math.round((progress.value.currentCount / progress.value.targetCount) * 100)) : 0,
)
const leftText = computed(() => {
  const c = challenge.value
  if (!c) return ''
  if (c.status === 'UPCOMING') return `${shortDate(c.startDate)}에 시작해요`
  if (c.status === 'ENDED') return '종료된 챌린지예요'
  const left = daysLeft(c.endDate)
  return left === 0 ? '오늘 마감이에요' : `마감까지 ${left}일`
})
// 참여 카드의 세 번째 숫자 칸: 진행 중이면 남은 날, 예정이면 시작일, 종료면 종료일
const timeStat = computed(() => {
  const c = challenge.value
  if (!c) return null
  if (c.status === 'UPCOMING') return { label: '시작', value: shortDate(c.startDate), unit: '' }
  if (c.status === 'ENDED') return { label: '종료', value: shortDate(c.endDate), unit: '' }
  const left = daysLeft(c.endDate)
  return left === 0 ? { label: '마감', value: '오늘', unit: '' } : { label: '남은 기간', value: left, unit: '일' }
})
// 참여 전 안내 문구
const joinHint = computed(() => {
  const c = challenge.value
  if (!c) return ''
  if (c.status === 'UPCOMING') return `${shortDate(c.startDate)}에 시작하면 참여할 수 있어요.`
  if (c.status === 'ENDED') return '종료된 챌린지예요.'
  return `참여하고 기간 안에 ${c.targetCount}일 인증 후기를 남기면 달성이에요.`
})

async function load(id) {
  loading.value = true
  errorMessage.value = ''
  notFound.value = false
  progress.value = null
  actionError.value = ''
  try {
    challenge.value = await getChallenge(id)
    if (challenge.value.joinedByMe) progress.value = await getMyProgress(id)
  } catch (e) {
    challenge.value = null
    notFound.value = e.apiError?.status === 404
    errorMessage.value = e.apiError?.message ?? '불러오지 못했습니다.'
  } finally {
    loading.value = false
  }
  if (challenge.value) loadPosts(1)
}

async function loadPosts(p) {
  postsLoading.value = true
  try {
    const data = await getChallengePosts(challenge.value.challengeId, { page: p, size: POSTS_SIZE })
    posts.value = p === 1 ? data.items : [...posts.value, ...data.items]
    postsTotal.value = data.totalCount
    postsPage.value = p
  } catch {
    // 후기 목록 실패는 본문을 막지 않는다
  } finally {
    postsLoading.value = false
  }
}

async function join() {
  if (!auth.isLoggedIn) {
    router.push({ name: 'login', query: { redirect: route.fullPath } })
    return
  }
  joining.value = true
  actionError.value = ''
  try {
    progress.value = await joinChallenge(challenge.value.challengeId)
    if (!challenge.value.joinedByMe) {
      challenge.value = { ...challenge.value, joinedByMe: true, participantCount: challenge.value.participantCount + 1 }
    }
  } catch (e) {
    actionError.value = e.apiError?.message ?? '참여하지 못했습니다.'
  } finally {
    joining.value = false
  }
}

async function onDelete() {
  if (!confirmingDelete.value) {
    confirmingDelete.value = true
    clearTimeout(confirmTimer)
    confirmTimer = setTimeout(() => (confirmingDelete.value = false), 5000)
    return
  }
  deleting.value = true
  try {
    await deleteChallenge(challenge.value.challengeId)
    router.replace({ name: 'challenges' })
  } catch (e) {
    actionError.value = e.apiError?.message ?? '삭제하지 못했습니다.'
    confirmingDelete.value = false
  } finally {
    deleting.value = false
  }
}

function formatDateTime(iso) {
  return iso ? iso.slice(0, 16).replace('T', ' ') : ''
}

watch([() => route.params.id, () => auth.user?.userId], ([id]) => id && load(id), { immediate: true })
onBeforeUnmount(() => clearTimeout(confirmTimer))
</script>

<template>
  <section>
    <p class="crumb"><RouterLink :to="{ name: 'challenges' }">← 챌린지 목록</RouterLink></p>

    <p v-if="loading && !challenge" class="muted">불러오는 중…</p>
    <LoadError
      v-else-if="errorMessage"
      :message="notFound ? '없는 챌린지입니다.' : errorMessage"
      :retry="!notFound"
      @retry="load(route.params.id)"
    />

    <template v-else-if="challenge">
      <header class="hero">
        <CoverImage
          :src="challenge.imageUrl"
          :mark="monthMark(challenge.startDate)"
          :tone="challenge.challengeId"
          :alt="challenge.title"
          class="hero-img"
        />
        <div class="hero-body">
          <span class="badge" :class="`is-${challenge.status.toLowerCase()}`">{{ STATUS_LABEL[challenge.status] }}</span>
          <h1>{{ challenge.title }}</h1>
          <p class="period muted">
            {{ shortDate(challenge.startDate) }} ~ {{ shortDate(challenge.endDate) }} · {{ leftText }}
          </p>
          <p v-if="challenge.ingredient" class="ingredient">
            <span class="muted">대상 재료</span>
            <RouterLink :to="{ name: 'ingredient', params: { id: challenge.ingredient.ingredientId } }" class="chip">
              {{ challenge.ingredient.name }}
            </RouterLink>
          </p>
        </div>
      </header>

      <div class="layout">
        <!-- 참여 카드: 데스크톱은 오른쪽에 붙어 따라오고, 휴대폰은 본문 위 -->
        <aside class="join-card" :class="{ 'is-done': progress?.completed }" aria-label="참여">
          <dl class="stats">
            <div>
              <dt>목표</dt>
              <dd><strong>{{ challenge.targetCount }}</strong>일 인증</dd>
            </div>
            <div>
              <dt>참여</dt>
              <dd><strong>{{ challenge.participantCount }}</strong>명</dd>
            </div>
            <div v-if="timeStat">
              <dt>{{ timeStat.label }}</dt>
              <dd><strong>{{ timeStat.value }}</strong>{{ timeStat.unit }}</dd>
            </div>
          </dl>

          <div v-if="progress" class="progress">
            <div class="progress-head">
              <strong>{{ progress.completed ? '🎉 달성했어요!' : '내 달성도' }}</strong>
              <span><strong>{{ progress.currentCount }}</strong> / {{ progress.targetCount }}일</span>
            </div>
            <div
              class="bar"
              role="progressbar"
              :aria-valuenow="progress.currentCount"
              aria-valuemin="0"
              :aria-valuemax="progress.targetCount"
            >
              <span :style="{ width: `${percent}%` }"></span>
            </div>
            <p class="muted small">같은 날 여러 번 올린 후기는 하루로 셉니다. 참여한 뒤에 쓴 후기만 인정돼요.</p>
          </div>
          <p v-else class="hint muted">{{ joinHint }}</p>

          <div class="actions">
            <template v-if="challenge.joinedByMe">
              <RouterLink
                v-if="challenge.status === 'ONGOING'"
                :to="{ name: 'post-new', query: { challengeId: challenge.challengeId } }"
                class="button primary"
              >
                인증 후기 쓰기
              </RouterLink>
            </template>
            <button
              v-else-if="challenge.status === 'ONGOING'"
              type="button"
              class="primary"
              :disabled="joining"
              @click="join"
            >
              {{ joining ? '참여하는 중…' : '참여하기' }}
            </button>
            <button v-if="auth.isAdmin" type="button" class="admin" :class="{ danger: confirmingDelete }" :disabled="deleting" @click="onDelete">
              {{ deleting ? '삭제 중…' : confirmingDelete ? '한 번 더 누르면 삭제' : '챌린지 삭제' }}
            </button>
          </div>
          <p v-if="confirmingDelete" class="muted small">참여 기록이 지워지고, 연결된 후기는 일반 후기로 남습니다.</p>
          <p v-if="actionError" class="error small">{{ actionError }}</p>
        </aside>

        <div class="main">
          <div v-if="challenge.description" class="block">
            <h2>소개</h2>
            <p class="desc">{{ challenge.description }}</p>
          </div>

          <div class="block">
            <h2>인증 후기 <span class="muted count">({{ postsTotal }})</span></h2>
            <p v-if="!postsLoading && posts.length === 0" class="empty muted">
              아직 인증 후기가 없어요.<template v-if="challenge.joinedByMe && challenge.status === 'ONGOING'"> 첫 후기를 남겨 보세요.</template>
            </p>
            <ul v-else class="posts">
              <li v-for="p in posts" :key="p.postId">
                <RouterLink :to="{ name: 'post', params: { id: p.postId } }">{{ p.title }}</RouterLink>
                <span v-if="p.commentCount" class="muted small"> [{{ p.commentCount }}]</span>
                <span class="muted small meta">
                  {{ p.author.nickname }} · {{ formatDateTime(p.createdAt) }}
                </span>
              </li>
            </ul>
            <button v-if="posts.length < postsTotal" type="button" :disabled="postsLoading" @click="loadPosts(postsPage + 1)">
              {{ postsLoading ? '불러오는 중…' : '더 보기' }}
            </button>
          </div>
        </div>
      </div>
    </template>
  </section>
</template>

<style scoped>
.crumb {
  margin: 0 0 0.75rem;
  font-size: 0.9rem;
}
.hero {
  display: flex;
  flex-wrap: wrap;
  gap: 1.5rem;
  align-items: center;
}
.hero-img {
  width: 320px;
  max-width: 100%;
  aspect-ratio: 16 / 9;
  object-fit: cover;
  border-radius: var(--radius);
  border: 1px solid var(--line);
  box-shadow: var(--shadow);
}
.hero-body {
  flex: 1;
  min-width: 240px;
}
.hero-body h1 {
  margin: 0.4rem 0 0.3rem;
}
.hero-body p {
  margin: 0.25rem 0;
}
.hero-body .ingredient {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.6rem;
  font-size: 0.9rem;
}
.chip {
  padding: 0.15rem 0.7rem;
  border: 1px solid var(--accent);
  border-radius: 999px;
  color: var(--accent);
  font-weight: 600;
  text-decoration: none;
}
.chip:hover {
  background: var(--accent);
  color: #fff;
}
.badge {
  display: inline-block;
  padding: 0.05rem 0.55rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
  background: var(--surface-2);
  color: var(--muted);
}
.badge.is-ongoing {
  background: var(--accent);
  color: #fff;
}
.badge.is-upcoming {
  border: 1px solid var(--accent);
  color: var(--accent);
}

/* 본문 | 참여 카드 */
.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 2rem;
  align-items: start;
  margin-top: 1.75rem;
}
.join-card {
  grid-column: 2;
  grid-row: 1;
  position: sticky;
  top: 80px;
  display: grid;
  gap: 1rem;
  padding: 1.25rem;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
}
.join-card.is-done {
  border-color: var(--accent);
}
.main {
  grid-column: 1;
  grid-row: 1;
}
@media (max-width: 760px) {
  .layout {
    grid-template-columns: minmax(0, 1fr);
    gap: 1.25rem;
    margin-top: 1.25rem;
  }
  .join-card,
  .main {
    grid-column: auto;
    grid-row: auto;
  }
  .join-card {
    position: static;
  }
}

/* 목표·참여·기간 숫자 칸 */
.stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  margin: 0;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--bg);
}
.stats > div {
  padding: 0.6rem 0.4rem;
  text-align: center;
}
.stats > div + div {
  border-left: 1px solid var(--line);
}
.stats dt {
  color: var(--muted);
  font-size: 0.75rem;
}
.stats dd {
  margin: 0.1rem 0 0;
  font-size: 0.8rem;
}
.stats strong {
  margin-right: 0.1rem;
  color: var(--accent-strong);
  font-family: var(--font-serif);
  font-size: 1.35rem;
}
.hint {
  margin: 0;
  font-size: 0.9rem;
}
.actions {
  display: grid;
  gap: 0.5rem;
}
.actions:empty {
  display: none;
}
.actions > * {
  width: 100%;
  text-align: center;
}
.button {
  display: inline-block;
  padding: 0.55rem 0.9rem;
  border: 1px solid var(--line);
  border-radius: 8px;
  text-decoration: none;
}
.primary {
  padding: 0.6rem 0.9rem;
  border-color: var(--accent);
  background: var(--accent);
  color: #fff;
  font-weight: 600;
}
.primary:hover {
  border-color: var(--accent-strong);
  background: var(--accent-strong);
  color: #fff;
}
.primary:disabled {
  opacity: 0.6;
}
.admin {
  font-size: 0.85rem;
}
.danger {
  border-color: var(--danger);
  background: var(--danger);
  color: #fff;
}
.progress-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 0.5rem;
}
.progress-head span strong {
  color: var(--accent-strong);
  font-family: var(--font-serif);
  font-size: 1.2rem;
}
.bar {
  height: 10px;
  border-radius: 999px;
  background: var(--surface-2);
  overflow: hidden;
}
.bar span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--accent);
  transition: width 0.3s;
}
.progress p {
  margin: 0.5rem 0 0;
}
.block + .block {
  margin-top: 1.75rem;
}
.block h2 {
  margin-top: 0;
}
.count {
  font-family: var(--font-sans);
  font-size: 0.9rem;
  font-weight: 500;
}
.desc {
  margin: 0;
  white-space: pre-line;
  max-width: 72ch;
}
.empty {
  padding: 1.25rem;
  border: 1px dashed var(--line-strong);
  border-radius: var(--radius-sm);
  text-align: center;
}
.posts {
  display: grid;
  gap: 0.1rem;
  margin: 0 0 0.75rem;
  padding: 0;
  list-style: none;
}
.posts li {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.3rem;
  padding: 0.55rem 0;
  border-bottom: 1px dashed var(--line);
}
/* 띄어쓰기 없는 긴 후기 제목도 줄을 나눈다 */
.posts li a {
  min-width: 0;
  overflow-wrap: anywhere;
}
.meta {
  margin-left: auto;
}
.small {
  font-size: 0.8rem;
}
</style>
