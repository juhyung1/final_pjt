import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  certifyChallenge,
  getChallenge,
  joinChallenge,
  leaveChallenge,
  uncertifyChallenge,
} from '@/api/challenges'
import { challengeErrorMessage, getCheckin, normalizeDetail } from '@/api/challengeView'
import { toApiError } from '@/api/http'
import type { ApiError } from '@/types/api'
import type { Certification, ChallengeAction, ChallengeDetail } from '@/types/challenge'
import { useCertifyCandidates } from './useCertifyCandidates'
import { useChallengeRecord } from './useChallengeRecord'

/**
 * S-27 챌린지 상세의 상태. 참여·취소, 달성도, 기록 현황, 체크아웃·실험 인증과 인증 내역을 한 화면에서 한다.
 * 인증·인증 취소는 서버가 "진행 중(period=ONGOING)이고 참여 중"일 때만 받는다. 화면도 서버가 준 period 로
 * 같은 기준을 써서 비활성으로 보여 준다(브라우저 날짜와 비교하지 않는다).
 */
export function useChallengeDetail() {
  const route = useRoute()
  const router = useRouter()

  const id = computed(() => String(route.params.id))
  const challenge = ref<ChallengeDetail | null>(null)
  const loading = ref(false)
  const error = ref<ApiError | null>(null)

  // 참여·인증 같은 변경 요청이 진행 중이면 다른 변경 버튼을 모두 잠근다(더블 클릭·동시 요청 방지).
  const busyKey = ref<ChallengeAction | ''>('') // 진행 중인 변경 요청 이름. 비어 있으면 놀고 있다.
  const busy = computed(() => busyKey.value !== '')
  const actionError = ref('')
  const notice = ref('')

  const notFound = computed(() => error.value?.status === 404)
  const participation = computed(() => challenge.value?.participation ?? null)
  const joined = computed(() => participation.value !== null)
  const period = computed(() => challenge.value?.period ?? '')
  const canCertify = computed(() => joined.value && period.value === 'ONGOING')
  const progress = computed(() => participation.value?.progress ?? null)
  const certifications = computed(() => participation.value?.certifications ?? [])

  // 인증 영역이 잠긴 이유. 참여 전 → 시작 전 → 끝남 순으로 안내한다.
  const lockedReason = computed(() => {
    if (canCertify.value || !challenge.value) return ''
    if (!joined.value) return '참여하면 체크아웃·실험 중 하나를 골라 인증할 수 있어요.'
    if (period.value === 'UPCOMING') return '챌린지가 시작되면 인증할 수 있어요.'
    return '끝난 챌린지라 더 이상 인증하거나 인증을 취소할 수 없어요.'
  })

  const certify = useCertifyCandidates(challenge, canCertify, certifications)
  const { activityType, selected, loadCandidates } = certify
  const recordView = useChallengeRecord(challenge)

  let requestSeq = 0
  /** silent: 변경 요청 뒤 새로 읽을 때. 화면을 비우거나 로딩 표시로 바꾸지 않는다. */
  async function load({ silent = false } = {}) {
    const seq = ++requestSeq
    if (!silent) {
      loading.value = true
      error.value = null
    }
    try {
      const data = await getChallenge(id.value)
      if (seq !== requestSeq) return
      challenge.value = normalizeDetail(data)
      error.value = null
    } catch (e) {
      if (seq !== requestSeq) return
      const err = toApiError(e)
      if (err.status === 403) {
        router.push('/')
        return
      }
      if (silent && err.status !== 404) {
        actionError.value = challengeErrorMessage(err)
        return
      }
      challenge.value = null
      error.value = err
    } finally {
      if (seq === requestSeq && !silent) loading.value = false
    }
  }

  watch(
    id,
    () => {
      if (route.name !== 'ChallengeDetail') return
      // 다른 챌린지로 바뀌면 이전 챌린지의 내용과 메시지를 바로 지운다.
      challenge.value = null
      actionError.value = ''
      notice.value = ''
      activityType.value = 'CHECKIN'
      load()
    },
    { immediate: true },
  )

  // --- 변경 요청 공통 처리 ---
  async function handleActionError(e: unknown, targetId: string, action: ChallengeAction) {
    const err = toApiError(e)
    if (err.status === 403) {
      router.push('/')
      return
    }
    if (err.status === 404 && err.code === 'CHALLENGE_NOT_FOUND') {
      challenge.value = null
      error.value = err
      return
    }
    actionError.value = challengeErrorMessage(err, action)
    // 409(이미 참여·이미 인증·기간 지남 등)나 404(활동·인증 내역 없음)는 화면이 오래된 것이니 다시 읽는다.
    if (err.status === 409 || err.status === 404) {
      await load({ silent: true })
      if (err.code === 'ACTIVITY_NOT_FOUND' && id.value === targetId) await loadCandidates()
    }
  }

  async function run(key: ChallengeAction, task: () => Promise<void>) {
    if (busy.value || !challenge.value) return
    const targetId = id.value
    busyKey.value = key
    actionError.value = ''
    notice.value = ''
    try {
      await task()
    } catch (e) {
      if (id.value === targetId) await handleActionError(e, targetId, key)
    } finally {
      busyKey.value = ''
    }
  }

  // --- 참여·취소 ---
  function onJoin() {
    return run('join', async () => {
      const targetId = id.value
      const data = await joinChallenge(targetId)
      if (id.value !== targetId) return
      requestSeq++ // 진행 중이던 읽기가 있으면 응답으로 덮어쓰지 않게 한다.
      challenge.value = normalizeDetail(data)
      notice.value = '챌린지에 참여했어요.'
    })
  }

  function onLeave() {
    return run('leave', async () => {
      const targetId = id.value
      await leaveChallenge(targetId)
      if (id.value !== targetId) return
      await load({ silent: true })
      notice.value = '참여를 취소했어요. 다시 참여하면 이전 인증이 되살아나요.'
    })
  }

  // --- 인증·인증 취소 ---
  function onCertify() {
    if (!selected.value) return undefined
    return run('certify', async () => {
      const targetId = id.value
      await certifyChallenge(targetId, activityType.value, Number(selected.value))
      if (id.value !== targetId) return
      selected.value = ''
      await load({ silent: true })
      notice.value = '활동을 인증했어요.'
    })
  }

  function onUncertify(cert: Certification) {
    return run('uncertify', async () => {
      const targetId = id.value
      await uncertifyChallenge(targetId, cert.activityType, cert.activityId)
      if (id.value !== targetId) return
      await load({ silent: true })
      notice.value = '인증을 취소했어요.'
    })
  }

  // 체크아웃은 인증 내역에 경험 기록 id 가 없어서, 누르면 체크아웃을 읽어 그 경험 기록(S-08)으로 보낸다.
  function openCheckin(cert: Certification) {
    return run('open', async () => {
      // 응답이 오기 전에 사용자가 다른 화면으로 갔으면 끌고 오지 않는다.
      const from = route.fullPath
      const checkin = await getCheckin(cert.activityId)
      if (route.fullPath !== from) return
      router.push({ name: 'ExperienceDetail', params: { id: checkin.experienceId } })
    })
  }

  return {
    challenge,
    loading,
    error,
    notFound,
    busyKey,
    busy,
    actionError,
    notice,
    participation,
    joined,
    period,
    canCertify,
    progress,
    lockedReason,
    certify,
    ...recordView,
    load,
    onJoin,
    onLeave,
    onCertify,
    onUncertify,
    openCheckin,
  }
}
