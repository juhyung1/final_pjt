import { computed, reactive, ref, watch, type Ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fieldErrorMap, toApiError } from '@/api/http'
import { createScrap as createPostingScrap, validateScrap } from '@/api/postings'
import { useAuthStore } from '@/stores/auth'
import type { Posting, Scrap, ScrapCreateRequest } from '@/types/posting'

type ScrapResult = 'saved' | 'duplicate' | null

/**
 * S-20 "관심 공고 저장" 모달의 상태. 스크랩만 회원 전용이라 비회원이 누르면 로그인 화면으로 보낸다(로그인하면 이 공고로 돌아온다).
 * 저장이 끝나면 화면 위에 한 줄(saved · duplicate)로 알린다. 다른 공고로 바뀌면 열린 창과 결과를 지운다.
 * 저장한 공고의 관심 공고 id(scrapId)도 들고 있어서 상세에서 바로 취소할 수 있다(useScrapCancel).
 * reload 는 이미 저장했다는 409 를 받았을 때 서버가 아는 scrapId 를 다시 받아 오는 데 쓴다.
 * 실시간 공공기관 공고 상세도 함께 쓴다. 그때는 저장 API(createScrap 인자)만 다르고 postingId 는 실시간 공고 번호다.
 */
export function useScrapForm(
  posting: Ref<Pick<Posting, 'id' | 'scrapId' | 'scrapped'> | null>,
  postingRouteId: Ref<string>,
  reload: () => Promise<void> = async () => {},
  createScrap: (payload: ScrapCreateRequest) => Promise<Scrap> = createPostingScrap,
) {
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
  // 방금 저장하면서 마감일을 내 일정에 새로 넣었는지(토스트에 안내한다)
  const scheduleAdded = ref(false)
  // 이 화면에서 저장·취소해 서버 응답보다 새로운 값: 숫자는 방금 저장한 scrapId, null 은 방금 취소함, undefined 는 서버가 준 값을 따른다.
  const localScrapId = ref<number | null | undefined>(undefined)
  const scrapId = computed<number | null>(() =>
    localScrapId.value !== undefined ? localScrapId.value : (posting.value?.scrapId ?? null),
  )
  // 이미 저장한 공고(서버 scrapped), 방금 저장했거나 이미 있다고(409) 들은 공고는 "관심 공고 저장됨"으로 보인다. 방금 취소했으면 아니다.
  const isSaved = computed(() =>
    localScrapId.value !== undefined
      ? localScrapId.value !== null || result.value === 'duplicate'
      : posting.value?.scrapped === true || result.value !== null,
  )

  watch(postingRouteId, () => {
    isOpen.value = false
    result.value = null
    scheduleAdded.value = false
    localScrapId.value = undefined
  })

  /** 관심 공고를 취소했다(id 가 아직 이 공고의 것일 때만). 저장 전 상태로 돌아가 다시 저장할 수 있다. */
  function markCancelled(id: number) {
    if (scrapId.value !== id) return
    localScrapId.value = null
    result.value = null
  }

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
      const created = await createScrap({ ...payload, note: payload.note || null })
      isOpen.value = false
      if (posting.value?.id === target.id) {
        scheduleAdded.value = created.scheduleAdded
        result.value = 'saved'
        localScrapId.value = created.id
      }
    } catch (e) {
      const err = toApiError(e)
      if (err.status === 409) {
        // 이미 저장한 공고다. 모달은 닫고 위쪽에 알린다. 취소할 수 있게 서버의 scrapId 를 다시 받는다.
        isOpen.value = false
        if (posting.value?.id === target.id) {
          result.value = 'duplicate'
          localScrapId.value = undefined
          void reload()
        }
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

  return {
    auth,
    isOpen,
    form,
    fieldErrors,
    error,
    requestId,
    isSaving,
    result,
    scheduleAdded,
    isSaved,
    scrapId,
    ask,
    save,
    markCancelled,
  }
}
