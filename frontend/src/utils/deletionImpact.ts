import type { DeletionImpact } from '@/types/experience'

/**
 * 기록·체크아웃을 지울 때 함께 사라지는 챌린지 인증을 알리는 문장. 사라질 인증이 없거나 값이 이상하면 빈 문자열.
 * 삭제 확인 모달의 기존 문장 뒤에 덧붙인다. subject 는 "이 ○○으로" 에 들어가는 말('기록'·'체크아웃').
 */
export function deletionImpactNotice(
  impact: DeletionImpact | null | undefined,
  subject = '기록',
): string {
  const count = Number(impact?.challengeCertificationCount)
  const challenges = Number(impact?.challengeCount)
  if (!Number.isFinite(count) || count <= 0) return ''
  const where = Number.isFinite(challenges) && challenges > 0 ? `챌린지 ${challenges}개에서 ` : ''
  return `이 ${subject}으로 인증한 ${where}인증 ${count}건이 함께 사라져요.`
}

/** 조회가 실패하면 빈 문자열을 준다. 안내는 덤이라 오류를 띄우지 않고 기존 문장만 보여 준다. */
export async function loadDeletionImpactNotice(
  fetchImpact: () => Promise<DeletionImpact>,
  subject = '기록',
): Promise<string> {
  try {
    return deletionImpactNotice(await fetchImpact(), subject)
  } catch {
    return ''
  }
}
