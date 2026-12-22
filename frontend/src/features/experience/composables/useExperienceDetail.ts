import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { deleteExperience, getExperience, getExperienceDeletionImpact } from '@/api/experiences'
import type { ApiError } from '@/types/api'
import type { Experience } from '@/types/experience'
import { useDeletionImpactNotice } from './useDeletionImpactNotice'
import { parseFromExperiment } from '@/utils/experimentToExperience'

/**
 * S-08 경험 기록 상세의 불러오기와 삭제. onCheckinRequested 는 S-07 이 ?checkin=new 로 넘겨 줬을 때
 * 기록이 화면에 그려진 뒤 1분 체크아웃 모달을 열도록 부모에게 알린다.
 */
export function useExperienceDetail(onCheckinRequested: () => void) {
  const route = useRoute()
  const router = useRouter()

  const id = computed(() => String(route.params.id))
  const record = ref<Experience | null>(null)
  const loading = ref(false)
  const error = ref<ApiError | null>(null)

  // S-07 이 저장하고 넘어올 때 붙이는 쿼리 표시. 한 번 읽고 주소에서 지워서 새로고침하면 다시 뜨지 않게 한다.
  //   ?updated=1  수정하고 왔다 → "분석이 오래됐어요" 안내
  //   ?checkin=new 새로 작성하고 왔다 → 1분 체크아웃(S-09)을 연다
  //   ?fromExperiment=<id>&jobRoleId=<id> "이 실험을 경험으로 기록하기"로 저장하고 왔다 → 체크아웃 뒤 그 실험의 전후 비교로 돌아가고, 체크아웃 관련 직무를 실험 직무로 미리 고른다
  //   ?from=analysis 직무 분석 근거 링크로 왔다 → "분석으로 돌아가기" 버튼
  const fromAnalysis = ref(route.query.from === 'analysis')
  const showUpdatedNotice = ref(route.query.updated === '1')
  let checkinRequested = route.query.checkin === 'new'
  // 체크아웃을 여는 흐름(checkin=new)에서만 뜻이 있다. 직무 id 는 실험에서 왔고 숫자일 때만 받는다.
  const fromExperiment = checkinRequested ? parseFromExperiment(route.query.fromExperiment) : null
  const jobRoleId = fromExperiment === null ? null : parseFromExperiment(route.query.jobRoleId)
  if (showUpdatedNotice.value || checkinRequested) {
    router.replace({ query: {} })
  }

  const confirmOpen = ref(false)
  const deleting = ref(false)
  const deleteError = ref('')
  const impact = useDeletionImpactNotice()

  let requestSeq = 0
  async function load() {
    const seq = ++requestSeq
    loading.value = true
    error.value = null
    // 다른 기록으로 바뀌면 이전 기록과 삭제 확인창을 바로 지운다.
    // 그래야 화면에 보이는 기록과 지워지는 기록이 어긋나지 않는다.
    if (record.value && String(record.value.id) !== String(id.value)) {
      record.value = null
      confirmOpen.value = false
      impact.reset()
    }
    try {
      const data = await getExperience(id.value)
      if (seq !== requestSeq) return
      record.value = data
      if (checkinRequested) {
        checkinRequested = false
        // record 가 렌더링돼 닫힌 모달이 마운트된 뒤 열어 포커스 초기화가 실행되게 한다.
        await nextTick()
        if (seq !== requestSeq) return
        onCheckinRequested()
      }
    } catch (e) {
      if (seq !== requestSeq) return
      const err = toApiError(e)
      if (err.status === 403) {
        router.push('/')
        return
      }
      record.value = null
      error.value = err
    } finally {
      if (seq === requestSeq) loading.value = false
    }
  }

  // 저장 직후 이 화면으로 올 때와, 다른 경로로 떠나는 중에는 불러오지 않는다.
  watch(
    id,
    () => {
      if (route.name === 'ExperienceDetail') load()
    },
    { immediate: true },
  )

  // 결과물 링크는 http(s) 주소일 때만 링크로 연다(javascript: 같은 주소 차단).
  const safeLink = computed(() => {
    const link = record.value?.outputLink
    return typeof link === 'string' && /^https?:\/\//i.test(link) ? link : ''
  })

  // 모달을 연 뒤 함께 사라질 챌린지 인증 안내를 불러온다. 기다리지 않고, 실패하면 기존 문장만 보인다.
  const deleteMessage = computed(() =>
    impact.withNotice('지운 기록은 되돌릴 수 없고, 관련 분석을 다시 해야 해요.'),
  )

  function askDelete() {
    deleteError.value = ''
    confirmOpen.value = true
    if (record.value) {
      const targetId = record.value.id
      void impact.load(() => getExperienceDeletionImpact(targetId))
    }
  }

  async function onDelete() {
    // 화면에 보이는 기록만 지운다.
    if (deleting.value || !record.value) return
    const targetId = record.value.id
    deleting.value = true
    deleteError.value = ''
    try {
      await deleteExperience(targetId)
      await router.replace({ name: 'ExperienceList' })
    } catch (e) {
      const err = toApiError(e)
      if (err.status === 404) {
        // 이미 지워졌다. 목적은 이룬 셈이라 목록으로 간다.
        await router.replace({ name: 'ExperienceList' })
      } else if (err.status === 403) {
        router.push('/')
      } else {
        deleteError.value = err.requestId
          ? `${err.message} (문의 번호 ${err.requestId})`
          : err.message
      }
    } finally {
      deleting.value = false
    }
  }

  return {
    record,
    loading,
    error,
    showUpdatedNotice,
    fromAnalysis,
    fromExperiment,
    jobRoleId,
    safeLink,
    confirmOpen,
    deleting,
    deleteError,
    deleteMessage,
    load,
    askDelete,
    onDelete,
  }
}
