import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  deleteAdminPosting,
  getAdminPosting,
  listAdminPostings,
  saveAdminPosting,
} from '@/api/adminPostings'
import { fieldErrorMap, toApiError } from '@/api/http'
import { listJobRoles } from '@/api/jobRoles'
import { useAiJob } from '@/composables/useAiJob'
import { changedFields, refreshShownErrors } from '@/utils/fieldValidation'
import { resetAndReload } from '@/utils/resetAndReload'
import { filtersToQuery, hasFilters, parseFilters } from '../adminPostingFilters'
import { validateAdminPostingForm } from '../adminPostingRules'
import type { ApiError } from '@/types/api'
import type {
  AdminPosting,
  AdminPostingDeadlineStatus,
  AdminPostingExtractStatus,
  AdminPostingFilters,
  AdminPostingForm,
  AdminPostingItem,
  AdminPostingPayload,
} from '@/types/admin'
import type { JobRole } from '@/types/jobRole'

export const ADMIN_POSTING_PAGE_SIZE = 20
const CHECK_FIELDS_MESSAGE = '표시된 칸을 확인해 주세요.'

function blankForm(): AdminPostingForm {
  return {
    title: '',
    company: '',
    jobRoleId: '',
    careerCondition: 'ANY',
    sourceUrl: '',
    body: '',
    publishedAt: '',
    expiresAt: '',
    alwaysOpen: false,
    evalSplit: 'NONE',
  }
}

// 비어 있는 입력은 서버에 null 로 보낸다.
const orNull = (value: string | number): string | number | null => (value === '' ? null : value)
const textOrNull = (value: string): string | null => (value === '' ? null : value)

function toPayload(form: AdminPostingForm): AdminPostingPayload {
  return {
    title: textOrNull(form.title),
    company: textOrNull(form.company),
    jobRoleId: Number(orNull(form.jobRoleId)),
    careerCondition: textOrNull(form.careerCondition),
    sourceUrl: textOrNull(form.sourceUrl),
    body: textOrNull(form.body),
    publishedAt: textOrNull(form.publishedAt),
    expiresAt: form.alwaysOpen ? null : textOrNull(form.expiresAt),
    alwaysOpen: form.alwaysOpen,
    evalSplit: textOrNull(form.evalSplit),
  }
}

// 상세 응답을 입력칸 값으로. 비어 있는 선택 칸은 빈 문자열, 공고 구분은 미지정으로 채운다. 마감일이 없는 공고는 상시 채용으로 연다.
function toForm(data: AdminPosting): AdminPostingForm {
  return {
    title: data.title,
    company: data.company,
    jobRoleId: data.jobRoleId,
    careerCondition: data.careerCondition,
    sourceUrl: data.sourceUrl ?? '',
    body: data.body ?? '',
    publishedAt: data.publishedAt ?? '',
    expiresAt: data.expiresAt ?? '',
    alwaysOpen: data.expiresAt == null,
    evalSplit: data.evalSplit ?? 'NONE',
  }
}

/**
 * A-01 공고 관리의 상태: 목록·쪽 이동, 등록·수정 입력창, 삭제 확인, AI 추출 실행.
 * 쪽은 주소가 아니라 화면 상태로 둔다(옛 동작 그대로). 검색어·직무·마감·추출 상태 필터는 주소 쿼리와 맞춰 새로고침·뒤로 가기에도 남고,
 * 필터가 바뀌면 첫 쪽부터 다시 읽는다.
 */
export function useAdminPostings() {
  const route = useRoute()
  const router = useRouter()
  const filters = computed<AdminPostingFilters>(() => parseFilters(route.query))
  const isFiltered = computed(() => hasFilters(filters.value))
  const keywordInput = ref(filters.value.keyword)
  watch(
    () => filters.value.keyword,
    (value) => {
      keywordInput.value = value
    },
  )
  function setFilters(next: AdminPostingFilters) {
    return router.push({ name: 'AdminPosting', query: filtersToQuery(next) })
  }
  const search = () => setFilters({ ...filters.value, keyword: keywordInput.value.trim() })
  const changeRole = (jobRoleId: number | null) => setFilters({ ...filters.value, jobRoleId })
  const changeStatus = (deadlineStatus: AdminPostingDeadlineStatus | '') =>
    setFilters({ ...filters.value, deadlineStatus })
  const changeExtract = (extractStatus: AdminPostingExtractStatus | '') =>
    setFilters({ ...filters.value, extractStatus })
  const resetFilters = () =>
    setFilters({ keyword: '', jobRoleId: null, deadlineStatus: '', extractStatus: '' })

  const items = ref<AdminPostingItem[]>([])
  const page = ref(0)
  const total = ref(0)
  const loading = ref(false)
  const error = ref<ApiError | null>(null)
  const roles = ref<JobRole[]>([])
  const rolesError = ref('')
  const lastPage = computed(() => Math.max(0, Math.ceil(total.value / ADMIN_POSTING_PAGE_SIZE) - 1))

  const modalOpen = ref(false)
  const deleteTarget = ref<AdminPostingItem | null>(null)
  const editingItem = ref<AdminPostingItem | null>(null)
  const editingId = computed(() => editingItem.value?.id ?? null)
  const saving = ref(false)
  const formError = ref('')
  const errors = ref<Record<string, string>>({})
  const form = reactive<AdminPostingForm>(blankForm())
  // 창을 연 뒤 값을 고쳤는지. 다시 추출은 저장된 공고로 하므로 고친 값이 남아 있으면 막는다.
  const openedForm = ref('')
  const isFormChanged = computed(() => JSON.stringify(form) !== openedForm.value)

  // 오류가 보이는 칸은 값이 바뀔 때 다시 검사해 고치는 즉시 지운다(서버가 돌려준 칸 오류도). 마감일 오류는 게시일에도 기대므로 함께 본다.
  watch(
    () => ({ ...form }),
    (after, before) => {
      const changed = changedFields(before, after)
      // 상시 채용을 켜면 마감일 칸을 비운다(비우면 이 감시자가 한 번 더 돌아 마감일 오류를 정리한다).
      if (after.alwaysOpen && after.expiresAt) form.expiresAt = ''
      if (changed.includes('publishedAt') || changed.includes('alwaysOpen'))
        changed.push('expiresAt')
      if (!changed.length) return
      const next = refreshShownErrors(errors.value, validateAdminPostingForm(after), changed)
      if (next !== errors.value) errors.value = next
      if (formError.value === CHECK_FIELDS_MESSAGE && !Object.values(errors.value).some(Boolean))
        formError.value = ''
    },
  )

  const extractId = ref<number | null>(null)
  const ai = useAiJob()
  const aiBusy = computed(() => ['pending', 'running'].includes(ai.status.value))

  // 필터·쪽을 연달아 바꾸면 응답 순서가 뒤바뀔 수 있어 마지막 요청만 반영한다(회원 목록 useAdminUsers 와 같은 방식).
  let loadSeq = 0

  // keepList: 저장·삭제·AI 추출이 끝난 뒤 목록을 새로 읽을 때 쓴다. 로딩 표시로 목록을 통째로 바꾸면 화면이 짧아져 스크롤이 맨 위로 튀므로, 목록을 둔 채 값만 바꾼다.
  async function load(keepList = false): Promise<void> {
    const seq = ++loadSeq
    if (!keepList) loading.value = true
    error.value = null
    try {
      const data = await listAdminPostings(page.value, ADMIN_POSTING_PAGE_SIZE, filters.value)
      if (seq !== loadSeq) return
      items.value = data.content
      total.value = data.totalElements
      if (!items.value.length && page.value > 0 && page.value > lastPage.value) {
        page.value = lastPage.value
        return await load(keepList)
      }
    } catch (e) {
      if (seq === loadSeq) error.value = toApiError(e)
    } finally {
      if (seq === loadSeq) loading.value = false
    }
  }

  async function loadRoles() {
    try {
      roles.value = await listJobRoles()
      rolesError.value = ''
    } catch {
      rolesError.value = '직무 목록을 불러오지 못했어요. 다시 시도해 주세요.'
    }
  }

  function move(next: number) {
    page.value = next
    load()
  }

  // 주소의 필터가 바뀌면 첫 쪽부터. 다른 화면으로 떠나는 중에 바뀐 주소에는 반응하지 않는다.
  watch(
    () => JSON.stringify(filters.value),
    () => {
      if (route.name !== 'AdminPosting') return
      page.value = 0
      load()
    },
  )
  // 검색창의 핏루트 표시와 "초기화": 검색어와 조건을 지우고 첫 쪽부터 새로 받는다
  function resetAll() {
    keywordInput.value = ''
    page.value = 0
    return resetAndReload(() => filters.value, resetFilters, load)
  }

  // 수정 버튼을 연달아 누르면 상세 응답 순서가 뒤바뀔 수 있다. 마지막으로 누른 요청의 응답만 폼에 넣는다.
  let editSeq = 0
  function create() {
    if (saving.value) return
    editSeq++
    editingItem.value = null
    Object.assign(form, blankForm())
    openedForm.value = JSON.stringify(form)
    formError.value = ''
    errors.value = {}
    modalOpen.value = true
  }

  async function edit(item: AdminPostingItem) {
    if (saving.value) return
    const seq = ++editSeq
    formError.value = ''
    try {
      const data = await getAdminPosting(item.id)
      if (seq !== editSeq) return
      editingItem.value = item
      Object.assign(form, toForm(data))
      openedForm.value = JSON.stringify(form)
      errors.value = {}
      modalOpen.value = true
    } catch (e) {
      if (seq === editSeq) error.value = toApiError(e)
    }
  }

  async function save() {
    if (saving.value) return
    formError.value = ''
    errors.value = validateAdminPostingForm(form)
    if (Object.keys(errors.value).length) {
      formError.value = CHECK_FIELDS_MESSAGE
      return
    }
    saving.value = true
    try {
      await saveAdminPosting(editingId.value, toPayload(form))
      modalOpen.value = false
      if (editingId.value == null) page.value = 0
      await load(true)
    } catch (e) {
      const apiError = toApiError(e)
      formError.value = apiError.message
      errors.value = fieldErrorMap(apiError.fieldErrors)
    } finally {
      saving.value = false
    }
  }

  // 저장 중에는 ×·Esc 로 닫지 못하게 한다. 닫고 다른 폼을 연 뒤 앞 저장이 끝나면 새 폼이 닫히기 때문이다.
  function setModalOpen(open: boolean) {
    if (open || !saving.value) modalOpen.value = open
  }

  // 삭제와 다시 추출은 수정 창 안에 있다. 창을 두 개 겹치지 않게 수정 창을 닫고 묻고, 취소하면 적던 수정 창으로 돌아간다.
  function askDelete() {
    if (saving.value || !editingItem.value) return
    formError.value = ''
    deleteTarget.value = editingItem.value
    modalOpen.value = false
  }
  function setDeleteOpen(open: boolean) {
    if (open || saving.value) return
    deleteTarget.value = null
    formError.value = ''
    modalOpen.value = true
  }
  function extractAgain() {
    if (saving.value || !editingItem.value) return
    modalOpen.value = false
    startExtract(editingItem.value)
  }

  async function remove() {
    if (saving.value || !deleteTarget.value) return
    saving.value = true
    formError.value = ''
    try {
      await deleteAdminPosting(deleteTarget.value.id)
      deleteTarget.value = null
      await load(true)
    } catch (e) {
      formError.value = toApiError(e).message
    } finally {
      saving.value = false
    }
  }

  function startExtract(item: AdminPostingItem) {
    if (aiBusy.value) return
    extractId.value = item.id
    ai.startExtract(item.id)
  }
  watch(ai.status, (status) => {
    if (status === 'succeeded' || status === 'failed') load(true)
  })

  onMounted(() => {
    load()
    loadRoles()
  })

  return {
    items,
    page,
    total,
    loading,
    error,
    roles,
    rolesError,
    lastPage,
    filters,
    isFiltered,
    keywordInput,
    search,
    changeRole,
    changeStatus,
    changeExtract,
    resetFilters,
    resetAll,
    modalOpen,
    deleteTarget,
    editingItem,
    isFormChanged,
    saving,
    formError,
    errors,
    form,
    extractId,
    ai,
    aiBusy,
    load,
    loadRoles,
    move,
    create,
    edit,
    save,
    setModalOpen,
    askDelete,
    setDeleteOpen,
    remove,
    startExtract,
    extractAgain,
  }
}
