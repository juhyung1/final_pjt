import { computed, reactive, ref, watch, type Ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fieldErrorMap, toApiError } from '@/api/http'
import { createScrap, validateScrap } from '@/api/postings'
import { useAuthStore } from '@/stores/auth'
import type { Posting } from '@/types/posting'

type ScrapResult = 'saved' | 'duplicate' | null

/**
 * S-20 "관심 공고 저장" 모달의 상태. 스크랩만 회원 전용이라 비회원이 누르면 로그인 화면으로 보낸다(로그인하면 이 공고로 돌아온다).
 * 저장이 끝나면 화면 위에 한 줄(saved · duplicate)로 알린다. 다른 공고로 바뀌면 열린 창과 결과를 지운다.
 */
export function useScrapForm(posting: Ref<Posting | null>, postingRouteId: Ref<string>) {
  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()

  const isOpen = ref(false)
  const form = reactive({ reason: '', note: '' })
  const fieldErrors = ref<Record<string, string>>({})
  const error = ref('')
  const requestId = ref<string | null>(null)
  const isSaving = ref(false)
  const result = ref<ScrapResult>(null)
  // 이미 저장한 공고(서버 scrapped), 방금 저장했거나 이미 있다고(409) 들은 공고는 "관심 공고 ✓"로 보인다.
  const isSaved = computed(() => posting.value?.scrapped === true || result.value !== null)

  watch(postingRouteId, () => {
    isOpen.value = false
    result.value = null
  })

  function ask() {
    if (!auth.isLoggedIn) {
      router.push({ path: '/login', query: { redirect: route.fullPath } })
      return
    }
    form.reason = ''
    form.note = ''
    fieldErrors.value = {}
    error.value = ''
    requestId.value = null
    isOpen.value = true
  }

  async function save() {
    const target = posting.value
    if (isSaving.value || !target) return
    error.value = ''
    requestId.value = null
    const payload = { postingId: target.id, reason: form.reason.trim(), note: form.note.trim() }
    const problems = validateScrap(payload)
    if (problems.length) {
      fieldErrors.value = fieldErrorMap(problems)
      error.value = '입력한 내용을 확인해 주세요.'
      return
    }
    fieldErrors.value = {}

    isSaving.value = true
    try {
      await createScrap({ ...payload, note: payload.note || null })
      isOpen.value = false
      if (posting.value?.id === target.id) result.value = 'saved'
    } catch (e) {
      const err = toApiError(e)
      if (err.status === 409) {
        // 이미 저장한 공고다. 모달은 닫고 위쪽에 알린다.
        isOpen.value = false
        if (posting.value?.id === target.id) result.value = 'duplicate'
      } else if (err.status === 403) {
        router.push('/')
      } else {
        requestId.value = err.requestId
        fieldErrors.value = fieldErrorMap(err.fieldErrors)
        const loose = err.fieldErrors.filter((f) => !['reason', 'note'].includes(f.field))
        error.value =
          err.status === 400 && err.fieldErrors.length && loose.length === 0
            ? '입력한 내용을 확인해 주세요.'
            : [err.message, ...loose.map((f) => f.reason)].join(' ')
      }
    } finally {
      isSaving.value = false
    }
  }

  return { auth, isOpen, form, fieldErrors, error, requestId, isSaving, result, isSaved, ask, save }
}
