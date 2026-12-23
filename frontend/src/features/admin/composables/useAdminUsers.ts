import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router'
import { changeUserRole, listAdminUsers } from '@/api/adminUsers'
import { toApiError } from '@/api/http'
import { useToast } from '@/features/notification/composables/useToast'
import { patchUserRole } from '@/features/admin/adminUserRolePatch'
import { roleLabel, withRo } from '@/features/admin/adminUserText'
import { resetAndReload } from '@/utils/resetAndReload'
import type { ApiError } from '@/types/api'
import type { AdminUser, AssignableRole } from '@/types/admin'

export const ADMIN_USER_PAGE_SIZE = 20
export const ADMIN_USER_KEYWORD_MAX = 50

const one = (value: unknown): string => (typeof value === 'string' ? value : '')

interface ChangeTarget {
  user: AdminUser
  nextRole: AssignableRole
}

/**
 * A-04 회원 권한의 상태. 검색어·쪽은 주소에 둬서 새로고침·뒤로 가기에도 남는다 (A-02 와 같은 방식).
 * USER ↔ MENTOR 만 바꾼다. ADMIN 행은 버튼을 숨기고, 그사이 운영자가 된 회원은 서버가 409 ADMIN_ROLE_LOCKED 로 막는다.
 */
export function useAdminUsers() {
  const route = useRoute()
  const router = useRouter()

  const keyword = computed(() => one(route.query.keyword).trim().slice(0, ADMIN_USER_KEYWORD_MAX))
  const page = computed(() => Math.max(0, Number.parseInt(one(route.query.page), 10) || 0))

  function setQuery(patch: Record<string, string | number>) {
    const query: LocationQueryRaw = { ...route.query, ...patch }
    if (!('page' in patch)) delete query.page
    for (const key of Object.keys(query)) {
      if (query[key] === '' || query[key] === null || query[key] === 0) delete query[key]
    }
    return router.push({ name: 'AdminUser', query })
  }

  // --- 검색 ---
  const keywordInput = ref(keyword.value)
  watch(keyword, (value) => {
    keywordInput.value = value
  })
  function search() {
    setQuery({ keyword: keywordInput.value.trim().slice(0, ADMIN_USER_KEYWORD_MAX) })
  }

  // --- 목록 ---
  const items = ref<AdminUser[]>([])
  const total = ref(0)
  const loading = ref(false)
  const loadError = ref<ApiError | null>(null)
  const refreshError = ref<ApiError | null>(null) // 표를 둔 채 새로 읽다가 실패한 이유
  const lastPage = computed(() => Math.max(0, Math.ceil(total.value / ADMIN_USER_PAGE_SIZE) - 1))
  let loadSeq = 0 // 검색을 연달아 바꾸면 응답 순서가 뒤바뀔 수 있어 마지막 요청만 반영한다
  let isReading = false
  const { showToast } = useToast()

  // keepList: 역할 변경이 거절된 뒤 다시 읽을 때. 로딩 표시로 표를 바꾸면 화면이 짧아져 스크롤이 위로 튄다.
  async function load(keepList = false) {
    const seq = ++loadSeq
    isReading = true
    if (!keepList) loading.value = true
    loadError.value = null
    refreshError.value = null
    try {
      const data = await listAdminUsers({
        keyword: keyword.value,
        page: page.value,
        size: ADMIN_USER_PAGE_SIZE,
      })
      if (seq !== loadSeq) return
      items.value = data.content
      total.value = data.totalElements
      // 역할을 바꾸는 사이 회원이 줄어 빈 쪽이 되면 마지막 쪽으로 옮긴다
      if (!items.value.length && page.value > 0 && page.value > lastPage.value) {
        setQuery({ page: lastPage.value })
      }
    } catch (error) {
      if (seq !== loadSeq) return
      const apiError = toApiError(error)
      if (keepList) {
        refreshError.value = apiError
        return
      }
      items.value = []
      // 주소에 서버가 받지 않는 쪽 번호를 직접 넣었으면 첫 쪽으로 돌린다 (다시 시도해도 같은 400 이라서)
      if (apiError.code === 'INVALID_PAGE' && page.value > 0) return setQuery({ page: 0 })
      loadError.value = apiError
    } finally {
      if (seq === loadSeq) {
        loading.value = false
        isReading = false
      }
    }
  }
  watch(
    () => [keyword.value, page.value],
    () => load(),
  )
  onMounted(() => load())
  // 검색창의 핏루트 표시: 검색어를 지우고 목록을 새로 받는다
  function resetAll() {
    keywordInput.value = ''
    return resetAndReload(
      () => [keyword.value, page.value],
      () => setQuery({ keyword: '' }),
      load,
    )
  }
  // 읽는 중에 줄을 고쳤으면, 고치기 전에 보낸 응답이 덮지 않게 한 번 더 읽는다.
  function reloadIfReading() {
    if (isReading) void load(!loading.value)
  }

  // --- 역할 변경 ---
  const target = ref<ChangeTarget | null>(null)
  const changing = ref(false)
  const changeError = ref('')
  const notice = ref('')
  const failure = ref('') // 그사이 바뀐 회원이라 확인 창을 닫고 목록 위에 보여 주는 안내
  const confirmOpen = computed({
    get: () => Boolean(target.value),
    set: (open: boolean) => {
      if (!open) target.value = null
    },
  })
  // Figma A-04 확인창 문구: "민지에게 MENTOR 권한을 줄까요?" + 한 줄 설명.
  const confirmTitle = computed(() => {
    if (!target.value) return ''
    const { user, nextRole } = target.value
    return nextRole === 'MENTOR'
      ? `${user.nickname}에게 MENTOR 권한을 줄까요?`
      : `${user.nickname}의 MENTOR 권한을 거둘까요?`
  })
  const confirmMessage = computed(() =>
    target.value?.nextRole === 'MENTOR'
      ? '멘토 배지가 붙고 멘토 Q&A에 답할 수 있어요.'
      : '멘토 배지가 없어지고 멘토 Q&A에 답할 수 없게 돼요.',
  )

  function askChange(user: AdminUser) {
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
      notice.value = `‘${updated.nickname}’ 님의 역할을 ${withRo(roleLabel(updated.role))} 바꿨어요. 그 회원의 다음 요청부터 적용돼요.`
      target.value = null
      reloadIfReading()
    } catch (error) {
      const apiError = toApiError(error)
      // 그사이 운영자가 됐거나 탈퇴한 회원이면 다시 눌러도 같은 오류다. 확인 창을 닫고 목록을 다시 읽어 지금 상태를 보여 준다
      if (apiError.code === 'ADMIN_ROLE_LOCKED' || apiError.code === 'USER_NOT_FOUND') {
        failure.value = `‘${user.nickname}’ 님의 역할을 바꾸지 못했어요. ${apiError.message}`
        target.value = null
        // 화면이 그대로라 위의 안내 줄이 밖에 있을 수 있어 토스트로도 알린다.
        showToast({
          title: '역할을 바꾸지 못했어요',
          description: `‘${user.nickname}’ · ${apiError.message}`,
          placement: 'content',
        })
        // 알게 된 사실은 바로 반영해 같은 버튼을 또 누르지 않게 하고, 나머지는 표를 둔 채 다시 읽는다.
        if (apiError.code === 'ADMIN_ROLE_LOCKED') {
          items.value = patchUserRole(items.value, user.id, 'ADMIN')
        } else {
          items.value = items.value.filter((item) => item.id !== user.id)
          total.value = Math.max(0, total.value - 1)
        }
        void load(items.value.length > 0)
      } else {
        changeError.value = apiError.message
      }
    } finally {
      changing.value = false
    }
  }

  // 멘토 신청 승인으로 역할이 바뀐 회원이 표에 보이면 그 줄만 고친다(쪽·검색어 유지). 없으면 할 일이 없다.
  function markMentor(userId: number) {
    items.value = patchUserRole(items.value, userId, 'MENTOR')
    reloadIfReading()
  }

  return {
    page,
    keyword,
    keywordInput,
    items,
    total,
    loading,
    loadError,
    refreshError,
    lastPage,
    target,
    changing,
    changeError,
    notice,
    failure,
    confirmOpen,
    confirmTitle,
    confirmMessage,
    setQuery,
    search,
    resetAll,
    load,
    askChange,
    confirmChange,
    markMentor,
  }
}
