import { computed, reactive, ref, toRefs, watch, type Ref } from 'vue'
import { toApiError } from '@/api/http'
import {
  DEFAULT_EXPIRY_DAYS,
  buildShareUrl,
  createShare,
  defaultShareRoleId,
  emptyCreateState,
  endCreateSession,
  listMyShares,
  runCreate,
  shareBlockReason,
  shareErrorMessage,
  shareLimitReached,
  startCreateSession,
} from '@/api/shares'
import type { Analysis } from '@/types/analysis'

/**
 * S-10 "멘토에게 공유" 모달의 상태 (JL15). 직무 하나를 골라 읽기 전용 링크를 만든다.
 * 근거 경험 공개와 닉네임 공개는 꺼 둔 것이 기본이다. 한도(열린 5개)와 근거가 지워진 분석은 요청 전에 미리 알려 준다.
 * 만든 링크의 토큰 원문은 모달이 열려 있는 동안 화면 상태에만 있고, 닫으면 지운다.
 */
export function useShareCreate(
  open: Ref<boolean>,
  analysis: () => Analysis,
  initialRoleId: () => number | null,
) {
  const jobRoleId = ref<number | null>(null)
  const includeExperiences = ref(false)
  const showNickname = ref(false)
  const expiresInDays = ref(DEFAULT_EXPIRY_DAYS)

  // 선택칸(BaseSelect)은 글자나 숫자를 돌려주므로 숫자로 바꿔 담는다.
  const roleModel = computed({
    get: () => jobRoleId.value ?? '',
    set: (value: string | number) => {
      jobRoleId.value = Number(value)
    },
  })
  const expiryModel = computed({
    get: () => expiresInDays.value,
    set: (value: string | number) => {
      expiresInDays.value = Number(value)
    },
  })

  // 만드는 중·방금 만든 링크({ url, expiresAt })·오류. 모달이 열려 있는 동안을 한 세션으로 세어(shareFlows.ts),
  // 응답을 기다리는 사이에 닫았다 다시 열면 옛 요청(옛 공개 범위)의 응답을 버린다.
  const flow = reactive(emptyCreateState())
  const { creating, error, created } = toRefs(flow)

  // 열려 있는 공유 수를 미리 알려 한도에 닿으면 만들기를 막는다. 서버가 주는 전체 기준 openCount 를 쓴다
  // (목록은 만든 순 쪽이라 기록이 50건을 넘으면 열려 있는 링크가 첫 쪽 밖에 있을 수 있다). 한 건만 받으면 된다.
  // 못 받으면(null) 막지 않고 서버가 판단한다.
  const openCount = ref<number | null>(null)
  let loadSeq = 0
  async function loadMine() {
    const seq = ++loadSeq
    try {
      const data = await listMyShares({ page: 0, size: 1 })
      if (seq === loadSeq) openCount.value = data.openCount
    } catch {
      if (seq === loadSeq) openCount.value = null
    }
  }

  const blockReason = computed(() => shareBlockReason(analysis()))
  const limitReached = computed(() => shareLimitReached(openCount.value))

  watch(open, (isOpen) => {
    if (isOpen) {
      jobRoleId.value = defaultShareRoleId(analysis(), initialRoleId())
      includeExperiences.value = false
      showNickname.value = false
      expiresInDays.value = DEFAULT_EXPIRY_DAYS
      startCreateSession(flow)
      loadMine()
    } else {
      loadSeq++
      endCreateSession(flow) // 토큰 원문을 화면 상태에서 지운다
    }
  })

  async function onCreate() {
    if (blockReason.value || limitReached.value || jobRoleId.value === null) return
    // 보낼 값은 누른 순간의 선택으로 정한다. 응답이 늦게 와도 그 사이에 바뀐 체크박스와 섞이지 않는다.
    const options = {
      analysisId: analysis().id,
      jobRoleId: jobRoleId.value,
      includeExperiences: includeExperiences.value,
      showNickname: showNickname.value,
      expiresInDays: expiresInDays.value,
    }
    await runCreate(flow, () => createShare(options), {
      onSuccess: (result) => {
        loadMine()
        return {
          url: buildShareUrl(result.sharePath, window.location.origin),
          expiresAt: result.expiresAt,
        }
      },
      onDiscard: loadMine, // 닫았다 다시 연 뒤에 온 옛 응답: 링크는 서버에 만들어졌으니 열린 개수만 다시 받는다
      onFail: (e) => {
        const err = toApiError(e)
        // 한도 오류면 개수를 다시 받아 둔다
        if (err.code === 'SHARE_LIMIT') loadMine()
        return shareErrorMessage(err)
      },
    })
  }

  return {
    jobRoleId,
    roleModel,
    expiryModel,
    includeExperiences,
    showNickname,
    creating,
    error,
    created,
    blockReason,
    limitReached,
    onCreate,
  }
}
