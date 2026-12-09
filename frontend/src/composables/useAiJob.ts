import { onScopeDispose, ref } from 'vue'
import http, { toApiError } from '@/api/http'
import { announceAiJobFinished } from '@/features/notification/composables/useNotifications'
import type {
  AiFeature,
  AiJobError,
  AiJobPayload,
  AiJobResponse,
  AiJobStartOptions,
  AiJobStatus,
} from '@/types/ai'

const POLL_INTERVAL_MS = 2000
const POLL_TIMEOUT_MS = 60000
const MAX_POLL_ERRORS = 3

// 마지막 요청. 재시도할 때 같은 내용·같은 Idempotency-Key 로 다시 보내려고 기억한다.
interface LastRequest {
  feature: AiFeature
  payload: AiJobPayload
  idempotencyKey: string
  /** EXTRACT(공고 요구 추출)일 때만 */
  postingId?: number
}

/**
 * AI 작업 요청 + 폴링 (API 명세 2.6: POST /ai-jobs → 202, GET /ai-jobs/{id} 를 2초 간격, 최대 60초).
 *
 * status: idle · pending · running · succeeded · failed · timeout
 * start(feature, payload): feature 는 BRIEFING · EXPERIMENT · RETRO 등. payload 는 요청 본문에 그대로 합친다.
 * retry(): 실패면 POST /ai-jobs/{id}/retry, 시간 초과면 같은 작업을 다시 기다리고, 접수 전 실패면 처음부터 다시 요청한다.
 * cancel(): 폴링을 멈추고 아직 가는 중인 요청(접수 POST·상태 GET)을 AbortController 로 끊은 뒤 idle 로 돌아간다. 이미 접수된 서버 작업은 취소하지 않아 서버에서 끝날 수 있다.
 * open(id, feature, payload, accept): 이미 있는 작업을 GET 으로 읽어 이어서 보여 준다(알림에서 들어올 때). accept 가 거절하면 아무것도 바꾸지 않고 false 를 돌려주고, 조회 오류(404 등)는 던진다.
 * finishedAt: 서버가 알려 준 작업 완료 시각(SUCCEEDED·FAILED 일 때만, 아니면 null). 다시 열어 본 지난 작업의 "생성 시각"을 보여 줄 때 쓴다.
 * jobId: 서버가 접수한 작업 id(접수 전에는 null). 결과를 다른 API 로 읽는 화면(예: 실험 제안 목록)이 쓴다.
 * TResult: 작업 결과(result)의 모양. feature 마다 달라서 부르는 화면이 정한다.
 */
export function useAiJob<TResult = unknown>() {
  const status = ref<AiJobStatus>('idle')
  const result = ref<TResult | null>(null)
  const error = ref<AiJobError | null>(null)
  const jobId = ref<number | null>(null)
  const finishedAt = ref<string | null>(null)

  let lastRequest: LastRequest | null = null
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
      idempotencyKey: options.idempotencyKey ?? crypto.randomUUID(),
    }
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
      idempotencyKey: crypto.randomUUID(),
    }
    jobId.value = null
    status.value = 'pending'
    return submit()
  }

  async function submit() {
    if (!lastRequest) return
    const request = lastRequest
    const token = ++runToken
    try {
      const extract = request.feature === 'EXTRACT'
      const { data } = await http.post<AiJobResponse<TResult>>(
        extract ? `/admin/postings/${request.postingId}/extract` : '/ai-jobs',
        extract ? null : { feature: request.feature, ...request.payload },
        { headers: { 'Idempotency-Key': request.idempotencyKey }, signal: controller.signal },
      )
      if (token !== runToken) return
      jobId.value = data.id
      applyJob(data)
      if (!isFinished()) poll(token)
    } catch (e) {
      if (token !== runToken) return
      fail(toApiError(e))
    }
  }

  function poll(token: number) {
    const deadline = Date.now() + POLL_TIMEOUT_MS
    let errorCount = 0

    const tick = async () => {
      if (token !== runToken) return
      if (Date.now() >= deadline) {
        status.value = 'timeout'
        return
      }
      try {
        const { data } = await http.get<AiJobResponse<TResult>>(`/ai-jobs/${jobId.value}`, {
          signal: controller.signal,
        })
        if (token !== runToken) return
        errorCount = 0
        applyJob(data)
        if (isFinished()) return
      } catch (e) {
        if (token !== runToken) return
        // 일시적인 네트워크 오류는 몇 번 더 기다려 본다.
        if (++errorCount >= MAX_POLL_ERRORS) {
          retryPollOnly = true
          return fail(toApiError(e))
        }
      }
      timer = setTimeout(tick, POLL_INTERVAL_MS)
    }

    timer = setTimeout(tick, POLL_INTERVAL_MS)
  }

  function applyJob(job: AiJobResponse<TResult>) {
    finishedAt.value = job.finishedAt ?? null
    if (job.status === 'SUCCEEDED') {
      status.value = 'succeeded'
      result.value = job.result ?? null
      announceAiJobFinished() // 서버가 만든 완료 알림을 벨과 토스트에 바로 반영한다
    } else if (job.status === 'FAILED') {
      fail(job.error ?? { code: 'AI_JOB_FAILED', message: 'AI 응답을 받지 못했어요.' })
    } else {
      status.value = job.status === 'RUNNING' ? 'running' : 'pending'
    }
  }

  function fail(err: AiJobError) {
    clearTimer()
    error.value = err
    status.value = 'failed'
    if (jobId.value !== null) announceAiJobFinished()
  }

  function isFinished(): boolean {
    return ['succeeded', 'failed', 'timeout'].includes(status.value)
  }

  async function retry() {
    if (!lastRequest) return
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
        await http.post(`/ai-jobs/${jobId.value}/retry`, undefined, { signal: controller.signal })
      if (token !== runToken) return
      poll(token)
    } catch (e) {
      if (token !== runToken) return
      fail(toApiError(e))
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
    lastRequest = { feature, payload, idempotencyKey: crypto.randomUUID() }
    jobId.value = data.id
    applyJob(data)
    if (!isFinished()) poll(token)
    return true
  }

  function cancel() {
    reset()
    jobId.value = null
    status.value = 'idle'
  }

  onScopeDispose(() => {
    clearTimer()
    runToken++
    controller.abort()
  })

  return { status, result, error, jobId, finishedAt, start, startExtract, open, retry, cancel }
}
