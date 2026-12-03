<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { changeUserRole, listAdminUsers } from '@/api/adminUsers'
import { toApiError } from '@/api/http'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseConfirm from '@/components/base/BaseConfirm.vue'
import BaseEmpty from '@/components/base/BaseEmpty.vue'
import BaseInput from '@/components/base/BaseInput.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'

// A-04 회원 권한. 검색어·쪽은 주소에 둬서 새로고침·뒤로 가기에도 남는다 (A-02 와 같은 방식).
const PAGE_SIZE = 20
const KEYWORD_MAX = 50
const ROLE_LABELS = { USER: '일반 회원', MENTOR: '멘토', ADMIN: '운영자' }

const route = useRoute()
const router = useRouter()

function one(value) {
  return typeof value === 'string' ? value : ''
}
const keyword = computed(() => one(route.query.keyword).trim().slice(0, KEYWORD_MAX))
const page = computed(() => Math.max(0, Number.parseInt(one(route.query.page), 10) || 0))

function setQuery(patch) {
  const query = { ...route.query, ...patch }
  if (!('page' in patch)) delete query.page
  for (const key of Object.keys(query)) {
    if (query[key] === '' || query[key] === null || query[key] === 0) delete query[key]
  }
  router.push({ name: 'AdminUser', query })
}

// --- 검색 ---
const keywordInput = ref(keyword.value)
watch(keyword, (value) => { keywordInput.value = value })
function search() {
  setQuery({ keyword: keywordInput.value.trim().slice(0, KEYWORD_MAX) })
}

// --- 목록 ---
const items = ref([])
const total = ref(0)
const loading = ref(false)
const loadError = ref(null)
const lastPage = computed(() => Math.max(0, Math.ceil(total.value / PAGE_SIZE) - 1))
let loadSeq = 0 // 검색을 연달아 바꾸면 응답 순서가 뒤바뀔 수 있어 마지막 요청만 반영한다

async function load() {
  const seq = ++loadSeq
  loading.value = true
  loadError.value = null
  try {
    const data = await listAdminUsers({ keyword: keyword.value, page: page.value, size: PAGE_SIZE })
    if (seq !== loadSeq) return
    items.value = data.content
    total.value = data.totalElements
    // 역할을 바꾸는 사이 회원이 줄어 빈 쪽이 되면 마지막 쪽으로 옮긴다
    if (!items.value.length && page.value > 0 && page.value > lastPage.value) {
      setQuery({ page: lastPage.value })
    }
  } catch (error) {
    if (seq !== loadSeq) return
    items.value = []
    const apiError = toApiError(error)
    // 주소에 서버가 받지 않는 쪽 번호를 직접 넣었으면 첫 쪽으로 돌린다 (다시 시도해도 같은 400 이라서)
    if (apiError.code === 'INVALID_PAGE' && page.value > 0) return setQuery({ page: 0 })
    loadError.value = apiError
  } finally {
    if (seq === loadSeq) loading.value = false
  }
}
watch(() => [keyword.value, page.value], load)
onMounted(load)

// --- 역할 변경 ---
// USER ↔ MENTOR 만 바꾼다. ADMIN 행은 버튼을 숨기고, 그사이 운영자가 된 회원은 서버가 409 ADMIN_ROLE_LOCKED 로 막는다.
const target = ref(null) // { user, nextRole }
const changing = ref(false)
const changeError = ref('')
const notice = ref('')
const failure = ref('') // 그사이 바뀐 회원이라 확인 창을 닫고 목록 위에 보여 주는 안내
const confirmOpen = computed({
  get: () => Boolean(target.value),
  set: (open) => { if (!open) target.value = null },
})
const confirmTitle = computed(() =>
  target.value?.nextRole === 'MENTOR' ? '멘토 권한 부여' : '멘토 권한 회수',
)
const confirmMessage = computed(() => {
  if (!target.value) return ''
  const { user, nextRole } = target.value
  return nextRole === 'MENTOR'
    ? `‘${user.nickname}’ 님에게 멘토 권한을 줄까요?`
    : `‘${user.nickname}’ 님의 멘토 권한을 거둘까요?`
})

function askChange(user) {
  if (changing.value) return
  changeError.value = ''
  notice.value = ''
  failure.value = ''
  target.value = { user, nextRole: user.role === 'MENTOR' ? 'USER' : 'MENTOR' }
}

async function confirmChange() {
  if (changing.value || !target.value) return
  const { user, nextRole } = target.value
  changing.value = true
  changeError.value = ''
  try {
    const updated = await changeUserRole(user.id, nextRole)
    const index = items.value.findIndex((item) => item.id === updated.id)
    if (index >= 0) items.value[index] = updated
    notice.value = `‘${updated.nickname}’ 님의 역할을 ${withRo(ROLE_LABELS[updated.role] ?? updated.role)} 바꿨어요. 그 회원의 다음 요청부터 적용돼요.`
    target.value = null
  } catch (error) {
    const apiError = toApiError(error)
    // 그사이 운영자가 됐거나 탈퇴한 회원이면 다시 눌러도 같은 오류다. 확인 창을 닫고 목록을 다시 읽어 지금 상태를 보여 준다
    if (apiError.code === 'ADMIN_ROLE_LOCKED' || apiError.code === 'USER_NOT_FOUND') {
      failure.value = `‘${user.nickname}’ 님의 역할을 바꾸지 못했어요. ${apiError.message}`
      target.value = null
      load()
    } else {
      changeError.value = apiError.message
    }
  } finally {
    changing.value = false
  }
}

// 받침이 없거나 ㄹ 받침이면 '로', 아니면 '으로' (멘토로, 일반 회원으로)
function withRo(word) {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  if (code < 0 || code > 11171) return `${word}(으)로`
  const jong = code % 28
  return `${word}${jong === 0 || jong === 8 ? '로' : '으로'}`
}

function joinedAt(value) {
  return value ? String(value).slice(0, 10) : '-'
}
</script>

<template>
  <section class="page">
    <header class="page__head">
      <div>
        <h1>회원 권한</h1>
        <p>회원에게 멘토 권한을 주거나 거둡니다. 운영자 권한은 이 화면에서 바꿀 수 없어요.</p>
      </div>
    </header>

    <form class="search" role="search" @submit.prevent="search">
      <BaseInput
        v-model="keywordInput"
        label="회원 검색"
        placeholder="아이디 또는 닉네임"
        :maxlength="KEYWORD_MAX"
      />
      <BaseButton type="submit" :disabled="loading">검색</BaseButton>
    </form>

    <p v-if="notice" class="notice" role="status">{{ notice }}</p>
    <p v-if="failure" class="failure" role="alert">{{ failure }}</p>

    <BaseSpinner v-if="loading" />
    <LoadError v-else-if="loadError" :message="loadError.message" :request-id="loadError.requestId">
      <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
    </LoadError>
    <BaseEmpty
      v-else-if="!items.length"
      :message="keyword ? `‘${keyword}’에 맞는 회원이 없어요.` : '회원이 없어요.'"
    />
    <template v-else>
      <p>총 {{ total }}명</p>
      <table class="table">
        <thead>
          <tr><th scope="col">닉네임</th><th scope="col">아이디</th><th scope="col">역할</th><th scope="col">가입일</th><th scope="col"><span class="sr-only">권한 변경</span></th></tr>
        </thead>
        <tbody>
          <tr v-for="user in items" :key="user.id">
            <td><RouterLink :to="{ name: 'UserProfile', params: { id: user.id } }">{{ user.nickname }}</RouterLink></td>
            <td>{{ user.loginId }}</td>
            <td><span class="role" :class="`role--${user.role.toLowerCase()}`">{{ ROLE_LABELS[user.role] ?? user.role }}</span></td>
            <td>{{ joinedAt(user.createdAt) }}</td>
            <td>
              <span v-if="user.role === 'ADMIN'" class="muted">변경 불가</span>
              <BaseButton
                v-else
                size="sm"
                :variant="user.role === 'MENTOR' ? 'secondary' : 'primary'"
                :disabled="changing"
                @click="askChange(user)"
              >
                {{ user.role === 'MENTOR' ? '멘토 회수' : '멘토 부여' }}
              </BaseButton>
            </td>
          </tr>
        </tbody>
      </table>
      <nav v-if="lastPage > 0" class="pager" aria-label="쪽 이동">
        <BaseButton variant="secondary" :disabled="page === 0" @click="setQuery({ page: page - 1 })">이전</BaseButton>
        <span>{{ page + 1 }} / {{ lastPage + 1 }}</span>
        <BaseButton variant="secondary" :disabled="page >= lastPage" @click="setQuery({ page: page + 1 })">다음</BaseButton>
      </nav>
    </template>

    <BaseConfirm
      v-model="confirmOpen"
      :title="confirmTitle"
      :message="confirmMessage"
      :confirm-label="target?.nextRole === 'MENTOR' ? '부여' : '회수'"
      :danger="target?.nextRole === 'USER'"
      :loading="changing"
      :error="changeError"
      @confirm="confirmChange"
    />
  </section>
</template>

<style scoped>
.page { display: grid; gap: var(--space-4); }
.page__head p { margin: var(--space-2) 0 0; }
.search { display: flex; flex-wrap: wrap; align-items: flex-end; gap: var(--space-3); }
.notice { color: var(--color-success-600); }
.failure { color: var(--color-danger-600); }
.table { width: 100%; border-collapse: collapse; }
.table th, .table td { padding: var(--space-3); border-bottom: 1px solid var(--color-border); text-align: left; }
.role { padding: 2px var(--space-2); border-radius: var(--radius-md); border: 1px solid var(--color-border); font-size: 0.875rem; }
.role--mentor { font-weight: 600; }
.muted { color: var(--color-text-muted); font-size: 0.875rem; }
.pager { display: flex; align-items: center; justify-content: center; gap: var(--space-3); }
</style>
