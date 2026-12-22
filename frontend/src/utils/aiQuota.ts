// 오늘 남은 AI 횟수의 순수 규칙(응답 정리, 안내 문구). Vue·axios 를 불러오지 않아 노드 테스트로 확인한다.
import type { AiQuota } from '../types/aiQuota.ts'

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

/** 서버 응답을 AiQuota 로 좁힌다. 모양이 맞지 않으면 null(화면은 아무것도 보이지 않는다). */
export function toAiQuota(raw: unknown): AiQuota | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { limit, used, remaining, resetsAt, unlimited } = raw as Record<string, unknown>
  if (!isCount(limit) || !isCount(used) || !isCount(remaining)) return null
  return {
    limit,
    used,
    remaining,
    resetsAt: typeof resetsAt === 'string' ? resetsAt : '',
    unlimited: unlimited === true,
  }
}

/** setTimeout 은 약 24.8일(2^31ms)을 넘으면 바로 실행돼 버리므로, 한 번에 이만큼만 기다리고 깨어나서 다시 계산한다. */
export const MAX_QUOTA_WAIT_MS = 60 * 60 * 1000
/** 이미 새 날인데 아직 옛 숫자일 때(읽기 실패·기기 시계가 서버보다 빠름) 다시 읽어 보는 간격 */
export const QUOTA_RETRY_MS = 60 * 1000

function resetTime(quota: AiQuota): number | null {
  const at = Date.parse(quota.resetsAt)
  return Number.isNaN(at) ? null : at
}

/** 한도가 새로 채워지는 시각(resetsAt)을 지났는지. 시각을 읽을 수 없으면 false. */
export function isQuotaPastReset(quota: AiQuota, now: number): boolean {
  const at = resetTime(quota)
  return at !== null && now >= at
}

/**
 * 다음에 숫자를 확인할 때까지 기다릴 시간(ms). resetsAt 을 읽을 수 없으면 null(타이머를 걸지 않는다).
 * resetsAt 이 지났으면 QUOTA_RETRY_MS, 아니면 resetsAt 까지(최대 MAX_QUOTA_WAIT_MS — 넘으면 깨어나 다시 계산).
 */
export function quotaWaitMs(quota: AiQuota, now: number): number | null {
  const at = resetTime(quota)
  if (at === null) return null
  const left = at - now
  if (left <= 0) return QUOTA_RETRY_MS
  return Math.min(left, MAX_QUOTA_WAIT_MS)
}

/** 한도를 다 썼는지. 운영자(unlimited)는 다 쓰는 일이 없다. */
export function isQuotaExhausted(quota: AiQuota): boolean {
  return !quota.unlimited && quota.remaining <= 0
}

/** 화면에 보이는 한 줄. 다 썼으면 언제 다시 채워지는지 알려 준다. */
export function quotaMessage(quota: AiQuota): string {
  if (quota.unlimited) return '운영자는 AI 횟수 제한이 없어요.'
  if (isQuotaExhausted(quota)) return '오늘 AI 횟수를 다 썼어요. 내일 0시에 다시 채워져요.'
  return `오늘 남은 AI 횟수 ${quota.remaining}/${quota.limit}회`
}

/**
 * 남은 횟수를 읽는다. 읽기에 실패하면(로그인 전·서버 오류·모양 불일치) 던지지 않고 null 을 돌려준다.
 * 횟수 표시는 부가 정보라 읽지 못해도 화면이 아무 안내 없이 넘어가야 한다.
 */
export async function readAiQuota(load: () => Promise<unknown>): Promise<AiQuota | null> {
  try {
    return toAiQuota(await load())
  } catch {
    return null
  }
}
