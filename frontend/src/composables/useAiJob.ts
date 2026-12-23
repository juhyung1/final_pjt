import type { AxiosRequestConfig } from 'axios'
import { onScopeDispose, ref } from 'vue'
import http, { toApiError } from '@/api/http'
import { useToast } from '@/features/notification/composables/useToast'
import { refreshAiQuota } from '@/composables/useAiQuota'
import {
  announceAiJobFinished,
  announceAiJobSeen,
} from '@/features/notification/composables/useNotifications'
import type {
  AiFeature,
  AiJobError,
  AiJobPayload,
  AiJobResponse,
  AiJobStartOptions,
  AiJobStatus,
} from '@/types/ai'
import { startPolling } from '@/utils/aiPolling'
import {
  canResume,
  isResponseLost,
  newRequestKey,
  pickRequestKey,
  stoppedWaitingAfter,
} from '@/utils/aiRequestKey'

// 마지막 요청. 재시도할 때 같은 내용·같은 Idempotency-Key 로 다시 보내려고 기억한다.
interface LastRequest {
  feature: AiFeature
  payload: AiJobPayload
  idempotencyKey: string
  /** EXTRACT(공고 요구 추출)일 때만 */
  postingId?: number
}

// 접수·재시도 POST 의 끝: 작업 id, 서버가 거절했으면 null, 응답을 못 받아 접수됐는지 모르면 'lost'
type PostOutcome = number | 'lost' | null

interface UseAiJobOptions {
  /**
   * 서버가 최종 결과를 알려 줬을 때 부른다. 기본은 "이 화면이 결과를 봤다"는 신호(announceAiJobSeen)다.
   * 결과를 받아도 화면에 보이지 않을 수 있는 곳(닫아 둔 챗봇)은 보일 때까지 신호를 미루려고 바꿔 끼운다.
   */
  onFinished?: (jobId: number, finishedAt?: string | null) => void
}

/**
 * AI 작업 요청 + 폴링 (API 명세 2.6: POST /ai-jobs → 202, GET /ai-jobs/{id} 를 2초 간격, 최대 60초).
 *
 * status: idle · pending · running · succeeded · failed · timeout
 * start(feature, payload): feature 는 BRIEFING · EXPERIMENT · RETRO 등. payload 는 요청 본문에 그대로 합친다.
 * retry(): 실패면 POST /ai-jobs/{id}/retry, 시간 초과면 같은 작업을 다시 기다리고, 접수 전 실패면 처음부터 다시 요청한다.
 * cancel(): 중단(■) 버튼. 화면은 바로 idle 로 돌아가고, 서버에는 POST /ai-jobs/{id}/cancel 을 보내 결과도 알림도 만들지 않게 한다. 접수 POST 가 아직 가는 중이면 끊지 않고 응답의 id 를 받아 중단한다.
 * stoppedWaiting: cancel() 로 중단한 상태(요청이 가는 중이었을 때만 true). start·startExtract·open·retry·resume·discard 가 지운다.
 * resume(): 중단한 뒤 "다시 시도". 작업 id 를 알면 POST /ai-jobs/{id}/retry 로 다시 실행한다(한도를 더 쓰지 않는다). 모르면(접수 실패) 기억한 요청을 같은 Idempotency-Key 로 다시 보낸다. 기억한 요청이 없으면 아무것도 하지 않고 false.
 * discard(): 화면의 대상이 바뀌어 이전 요청을 버릴 때. 화면만 비우고 서버 작업은 그대로 둔다(끝나면 알림으로 알려 준다).
 * open(id, feature, payload, accept): 이미 있는 작업을 GET 으로 읽어 이어서 보여 준다(알림에서 들어올 때). accept 가 거절하면 아무것도 바꾸지 않고 false 를 돌려주고, 조회 오류(404 등)는 던진다.
 * finishedAt: 서버가 알려 준 작업 완료 시각(SUCCEEDED·FAILED 일 때만, 아니면 null). 다시 열어 본 지난 작업의 "생성 시각"을 보여 줄 때 쓴다.
 * jobId: 서버가 접수한 작업 id(접수 전에는 null). 결과를 다른 API 로 읽는 화면(예: 실험 제안 목록)이 쓴다.
 * TResult: 작업 결과(result)의 모양. feature 마다 달라서 부르는 화면이 정한다.
 */
export function useAiJob<TResult = unknown>(options: UseAiJobOptions = {}) {
  const { showToast } = useToast()
  const onFinished = options.onFinished ?? announceAiJobSeen
  const status = ref<AiJobStatus>('idle')
  const result = ref<TResult | null>(null)
  const error = ref<AiJobError | null>(null)
  const jobId = ref<number | null>(null)
  const stoppedWaiting = ref(false)
  const finishedAt = ref<string | null>(null)

  let lastRequest: LastRequest | null = null
  // 가는 중인 접수·재시도 POST
  let posting: Promise<PostOutcome> | null = null
  // 서버에 보낸 중단 요청. 끝나면 중단한 작업 id(접수된 적 없으면 null)를 준다. resume 은 이것이 끝난 뒤 다시 시도한다.
  let stopping: Promise<number | null> | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let runToken = 0 // cancel/재시작 시 이전 폴링 루프를 무효화한다
  let retryPollOnly = false
  // 요청마다 signal 을 넘겨 cancel·재시작·화면 이탈 때 진행 중인 요청을 끊는다(axios 가 signal 을 그대로 지원한다)
  let controller = new AbortController()

  function clearTimer() {
    clearTimeout(timer)
    timer = undefined
  }

  function reset() {
    clearTimer()
    runToken++
    controller.abort()
    controller = new AbortController()
    posting = null // 앞선 요청의 POST 가 아직 남아 있어도 새로 연 작업의 중단이 그 id 를 쓰지 않게 한다
    result.value = null
    error.value = null
    finishedAt.value = null
    retryPollOnly = false
  }

  // options.idempotencyKey: 같은 작업을 다시 열 때 쓰는 고정 키. 같은 키면 서버가 새로 만들지 않고 기존 작업을 돌려준다(한도도 다시 세지 않음).
  async function start(
    feature: AiFeature,
    payload: AiJobPayload = {},
    options: AiJobStartOptions = {},
  ) {
    reset()
    lastRequest = {
      feature,
      payload,
      idempotencyKey: pickRequestKey(options.idempotencyKey),
    }
    stoppedWaiting.value = stoppedWaitingAfter('start', status.value)
    stopping = null
    jobId.value = null
    status.value = 'pending'
    return submit()
  }

  async function startExtract(postingId: number) {
    reset()
    lastRequest = {
      feature: 'EXTRACT',
      payload: {},
      postingId,
      idempotencyKey: newRequestKey(),
    }
    stoppedWaiting.value = stoppedWaitingAfter('start', status.value)
    stopping = null
    jobId.value = null
    status.value = 'pending'
    return submit()
  }

  function sendRequest(request: LastRequest, config: AxiosRequestConfig) {
    const extract = request.feature === 'EXTRACT'
    return http.post<AiJobResponse<TResult>>(
      extract ? `/admin/postings/${request.postingId}/extract` : '/ai-jobs',
      extract ? null : { feature: request.feature, ...request.payload },
      { headers: { 'Idempotency-Key': request.idempotencyKey }, ...config },
    )
  }

  async function submit() {
    if (!lastRequest) return
    const request = lastRequest
    const token = ++runToken
    try {
      const { data } = await trackPost(sendRequest(request, { signal: controller.signal }))
      if (token !== runToken) return
      jobId.value = data.id
      // 같은 키로 보냈는데 전에 중단한 작업이면 그 작업을 다시 실행한다(새 작업·한도 소모 없음)
      if (data.error?.code === 'AI_JOB_CANCELLED') {
        await runAgain(data.id, token)
        return
      }
      void refreshAiQuota() // 접수하면 오늘 횟수에 센다
      applyJob(data)
      if (!isFinished()) poll(token)
    } catch (e) {
      if (token !== runToken) return
      fail(toApiError(e))
    }
  }

  function trackPost<R extends { data: { id: number } }>(request: Promise<R>): Promise<R> {
    const accepted = request.then(
      (response): PostOutcome => response.data.id,
      (e): PostOutcome => (isResponseLost(toApiError(e).status) ? 'lost' : null),
    )
    posting = accepted
    void accepted.then(() => {
      if (posting === accepted) posting = null
    })
    return request
  }

  /** 중단한 작업을 서버에서 다시 실행하고 결과를 기다린다. */
  async function runAgain(id: number, token: number) {
    try {
      await trackPost(
        http.post<AiJobResponse<TResult>>(`/ai-jobs/${id}/retry`, undefined, {
          signal: controller.signal,
        }),
      )
    } catch (e) {
      if (token !== runToken) return
      const apiError = toApiError(e)
      // 중단하기 전에 이미 끝났거나 중단 요청이 닿지 않아 아직 도는 작업이다. 상태를 읽어 그대로 잇는다.
      // 응답만 잃었으면 서버는 이미 다시 실행 중일 수 있어서 마찬가지로 상태를 읽는다.
      if (apiError.code !== 'AI_JOB_NOT_RETRYABLE' && !isResponseLost(apiError.status))
        return fail(apiError)
    }
    if (token === runToken) poll(token)
  }

  function poll(token: number) {
    startPolling<AiJobResponse<TResult>>({
      fetchJob: async () => {
        const { data } = await http.get<AiJobResponse<TResult>>(`/ai-jobs/${jobId.value}`, {
          signal: controller.signal,
        })
        return data
      },
      isCurrent: () => token === runToken,
      onJob: (job) => {
        applyJob(job)
        return isFinished()
      },
      onTimeout: () => {
        status.value = 'timeout'
      },
      onFailure: (e) => {
        retryPollOnly = true
        fail(toApiError(e))
      },
      now: Date.now,
      setTimer: (run, delayMs) => {
        timer = setTimeout(run, delayMs)
      },
    })
  }

  function applyJob(job: AiJobResponse<TResult>) {
    finishedAt.value = job.finishedAt ?? null
    if (job.status === 'SUCCEEDED') {
      status.value = 'succeeded'
      result.value = job.result ?? null
      // 결과를 지금 이 화면이 받았다고 서버에 알린다(서버가 그 작업의 완료 알림을 읽음으로 한다. 벨 배지·토스트가 또 뜨지 않게)
      void onFinished(job.id, job.finishedAt)
    } else if (job.status === 'FAILED') {
      failWith(job.error ?? { code: 'AI_JOB_FAILED', message: 'AI 응답을 받지 못했어요.' })
      void onFinished(job.id, job.finishedAt)
      void refreshAiQuota() // 서버 오류로 끝난 실패는 오늘 횟수에서 빠진다
    } else {
      status.value = job.status === 'RUNNING' ? 'running' : 'pending'
    }
  }

  // 화면 상태만 실패로 바꾼다(서버가 알려 준 실패는 applyJob 이 읽음 신호를 따로 보낸다).
  function failWith(err: AiJobError) {
    clearTimer()
    error.value = err
    status.value = 'failed'
  }

  // 통신 오류 등 서버가 최종 상태를 알려 주지 않은 실패. 알림은 그대로 두고 벨만 다시 읽는다(작업은 서버에서 계속될 수 있다).
  function fail(err: AiJobError) {
    failWith(err)
    if (jobId.value !== null) announceAiJobFinished()
    // 한도 초과(429)를 받았거나 접수된 작업이 실패했으면 남은 횟수가 달라졌을 수 있다(서버 오류 실패는 횟수에서 빠진다)
    if (jobId.value !== null || err.status === 429) void refreshAiQuota()
  }

  function isFinished(): boolean {
    return ['succeeded', 'failed', 'timeout'].includes(status.value)
  }

  async function retry() {
    if (!lastRequest) return
    stoppedWaiting.value = stoppedWaitingAfter('retry', status.value)
    stopping = null
    // 새 시도는 아직 끝나지 않았다. 지난 시도의 완료 시각을 남기면 이번 시도가 통신 오류로 멈춘 실패를 서버 실패로 잘못 본다.
    finishedAt.value = null
    // 접수 응답을 못 받았으면(jobId 없음) 같은 Idempotency-Key로 다시 보낸다.
    // 서버가 이미 접수했다면 첫 작업을 그대로 돌려주므로 AI 작업이 두 번 생기지 않는다.
    if (jobId.value === null) {
      clearTimer()
      error.value = null
      status.value = 'pending'
      return submit()
    }

    const wasTimeout = status.value === 'timeout' || retryPollOnly
    retryPollOnly = false
    clearTimer()
    const token = ++runToken
    error.value = null
    status.value = 'pending'
    try {
      if (!wasTimeout)
        await trackPost(
          http.post<AiJobResponse<TResult>>(`/ai-jobs/${jobId.value}/retry`, undefined, {
            signal: controller.signal,
          }),
        )
      if (token !== runToken) return
      // 횟수에서 빠졌던 실패를 다시 시도하면 다시 센다
      if (!wasTimeout) void refreshAiQuota()
      poll(token)
    } catch (e) {
      if (token !== runToken) return
      const apiError = toApiError(e)
      // 앞선 재시도나 이번 재시도의 응답만 잃어 서버에서는 이미 다시 돌고 있거나 끝난 작업일 수 있다. 상태를 읽어 잇는다
      if (apiError.code === 'AI_JOB_NOT_RETRYABLE' || isResponseLost(apiError.status))
        return poll(token)
      fail(apiError)
    }
  }

  async function open(
    existingId: number,
    feature: AiFeature,
    payload: AiJobPayload = {},
    accept: (job: AiJobResponse<TResult>) => boolean = () => true,
  ): Promise<boolean> {
    reset()
    const token = runToken
    const { data } = await http.get<AiJobResponse<TResult>>(`/ai-jobs/${existingId}`, {
      signal: controller.signal,
    })
    if (token !== runToken || !accept(data)) return false
    lastRequest = { feature, payload, idempotencyKey: newRequestKey() }
    stoppedWaiting.value = stoppedWaitingAfter('open', status.value)
    stopping = null
    jobId.value = data.id
    applyJob(data)
    if (!isFinished()) poll(token)
    return true
  }

  function clear() {
    reset()
    jobId.value = null
    status.value = 'idle'
  }

  function cancel() {
    const stopped = stoppedWaitingAfter('cancel', status.value)
    const acceptedId = jobId.value
    const sent = posting
    // 접수 응답의 id 를 알아야 서버에 중단을 보낼 수 있어서, 가는 중인 POST 는 끊지 않는다
    if (stopped && sent) controller = new AbortController()
    clear()
    stoppedWaiting.value = stopped
    // 둘 다 없으면 앞선 중단이 끝나길 기다리던 resume 을 다시 멈춘 것이라 그 중단을 그대로 둔다
    if (stopped && (sent || acceptedId !== null))
      stopping = stopOnServer(acceptedId, sent, lastRequest)
  }

  async function stopOnServer(
    acceptedId: number | null,
    sent: Promise<PostOutcome> | null,
    request: LastRequest | null,
  ) {
    const outcome = await sent
    let id = typeof outcome === 'number' ? outcome : acceptedId
    try {
      // 접수 응답만 잃었으면 같은 키로 다시 물어 id 를 찾는다(서버가 접수했으면 그 작업을 그대로 돌려준다)
      if (id === null && outcome === 'lost' && request)
        id = (await sendRequest(request, { skipErrorToast: true })).data.id
      if (id === null) return null
      await http.post(`/ai-jobs/${id}/cancel`, undefined, { skipErrorToast: true })
    } catch {
      showToast({ title: '중단하지 못했어요. 결과가 알림으로 올 수 있어요.' })
    }
    void refreshAiQuota() // 접수된 요청은 중단해도 오늘 횟수에 센다
    return id
  }

  async function resume(): Promise<boolean> {
    if (!canResume(lastRequest, status.value, stoppedWaiting.value)) return false
    stoppedWaiting.value = stoppedWaitingAfter('resume', status.value)
    clearTimer()
    error.value = null
    status.value = 'pending'
    const token = ++runToken
    const id = await stopping
    if (token !== runToken) return true
    stopping = null
    if (id === null) {
      await submit()
      return true
    }
    jobId.value = id
    await runAgain(id, token)
    return true
  }

  function discard() {
    clear()
    lastRequest = null
    stopping = null
    stoppedWaiting.value = stoppedWaitingAfter('reset', status.value)
  }

  onScopeDispose(() => {
    clearTimer()
    runToken++
    controller.abort()
  })

  return {
    status,
    result,
    error,
    jobId,
    finishedAt,
    stoppedWaiting,
    start,
    startExtract,
    open,
    retry,
    resume,
    cancel,
    discard,
  }
}
