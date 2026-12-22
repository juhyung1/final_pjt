import { computed, reactive, ref, toRefs, watch } from 'vue'
import { toApiError } from '@/api/http'
import {
  allowsAppliedAt,
  deleteMyApplication,
  emptyApplicationState,
  formFromApplication,
  getMyApplication,
  isSameAsSaved,
  runDeleteApplication,
  runLoadApplication,
  runSaveApplication,
  saveMyApplication,
  updatedAtText,
} from '@/api/applications'
import { useAuthStore } from '@/stores/auth'
import type { ApplicationTarget } from '@/types/application'

/**
 * S-20 사이드 "내 공고 관리"(JL19)의 상태. 회원만 쓴다. 비회원은 회원 전용 API 를 부르지 않는다(공개 화면 규칙).
 * 한 공고에 지원 상태는 한 건이라 "저장"이 없으면 만들고 있으면 통째로 바꾼다. 값 규칙은 api/applicationRules.ts,
 * 겹친 요청 규칙은 api/applicationFlows.ts 에 있다. 부모(상세 화면)가 :key 를 공고 번호로 주므로 다른 공고로 가면 새로 만들어진다.
 * 등록 공고는 번호, 실시간 공공기관 공고는 { livePostingId } 를 준다.
 */
export function useMyApplication(getTarget: () => ApplicationTarget) {
  const auth = useAuthStore()
  const state = reactive(emptyApplicationState())
  const {
    loading,
    loadError,
    saved,
    saving,
    deleting,
    saveError,
    fieldErrors,
    deleteError,
    notice,
  } = toRefs(state)
  const form = reactive(formFromApplication(null))
  const confirmOpen = ref(false)

  function load() {
    return runLoadApplication(state, () => getMyApplication(getTarget()), toApiError)
  }

  // 서버 값(불러오기·저장·삭제 결과)이 바뀌면 입력칸을 그 값으로 맞춘다. 저장이 실패하면 saved 가 그대로라 입력은 지워지지 않는다.
  watch(saved, (value) => Object.assign(form, formFromApplication(value)))

  watch(
    () => auth.isLoggedIn,
    (loggedIn) => {
      if (loggedIn) load()
    },
    { immediate: true },
  )

  const hasAppliedAt = computed(() => allowsAppliedAt(form.status))
  // 저장한 값이 있고 고친 것이 없으면 다시 저장할 필요가 없다. 저장한 값이 없으면 눌러서 무엇이 빠졌는지 알려 준다.
  const isUnchanged = computed(() => saved.value !== null && isSameAsSaved(form, saved.value))
  const appliedAtHint = computed(() => {
    if (hasAppliedAt.value) return ''
    return form.status === 'PLANNED'
      ? '지원 예정 상태에는 지원일을 적지 않아요.'
      : '지원 상태를 먼저 골라 주세요.'
  })
  const updatedText = computed(() => updatedAtText(saved.value?.updatedAt))

  // 지원 예정(또는 상태 미선택)이 되면 지원일 칸을 비운다(서버도 지원 예정에는 지원일을 받지 않는다).
  watch(
    () => form.status,
    (status) => {
      if (!allowsAppliedAt(status)) form.appliedAt = ''
    },
  )

  // 입력을 고치면 지난 결과 문구와 그 칸의 오류를 지운다
  function onEdit(field?: string) {
    state.notice = ''
    state.saveError = ''
    if (field && state.fieldErrors[field]) state.fieldErrors = { ...state.fieldErrors, [field]: '' }
  }

  function save() {
    return runSaveApplication(state, form, {
      send: (payload) => saveMyApplication(getTarget(), payload),
      toError: toApiError,
    })
  }

  async function remove() {
    const done = await runDeleteApplication(state, {
      send: () => deleteMyApplication(getTarget()),
      toError: toApiError,
    })
    if (done) confirmOpen.value = false
  }

  return {
    auth,
    loading,
    loadError,
    saved,
    saving,
    deleting,
    saveError,
    fieldErrors,
    deleteError,
    notice,
    form,
    confirmOpen,
    hasAppliedAt,
    isUnchanged,
    appliedAtHint,
    updatedText,
    load,
    onEdit,
    save,
    remove,
  }
}
