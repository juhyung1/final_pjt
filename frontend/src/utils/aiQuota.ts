// 오늘 남은 AI 횟수의 순수 규칙(응답 정리, 안내 문구). Vue·axios 를 불러오지 않아 노드 테스트로 확인한다.
import type { AiQuota } from '../types/aiQuota.ts'

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

/** 서버 응답을 AiQuota 로 좁힌다. 모양이 맞지 않으면 null(화면은 아무것도 보이지 않는다). */
export function toAiQuota(raw: unknown): AiQuota | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { limit, used, remaining, resetsAt } = raw as Record<string, unknown>
  if (!isCount(limit) || !isCount(used) || !isCount(remaining)) return null
  return { limit, used, remaining, resetsAt: typeof resetsAt === 'string' ? resetsAt : '' }
}

/** 한도를 다 썼는지 */
export function isQuotaExhausted(quota: AiQuota): boolean {
  return quota.remaining <= 0
}

/** 화면에 보이는 한 줄. 다 썼으면 언제 다시 채워지는지 알려 준다. */
export function quotaMessage(quota: AiQuota): string {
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
