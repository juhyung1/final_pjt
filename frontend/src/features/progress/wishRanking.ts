// "또 하고 싶었던 일" 순위 계산. 서버·화면을 모르는 순수 함수라 node 테스트가 그대로 불러 쓴다.
import type { Checkin, Experience } from '@/types/experience'

export const WISH_MAX_SCORE = 5

export interface WishItem {
  experience: Experience
  /** 체크아웃의 "다시 하고 싶은 정도" 평균(1~5, 소수 첫째 자리) */
  score: number
}

/** 점수를 남긴 경험만 점수가 높은 순으로. 체크아웃이 여러 번이면 평균이고, 점수가 같으면 최근 경험이 먼저다. */
export function rankWishes(
  experiences: Experience[],
  checkins: Pick<Checkin, 'experienceId' | 'retryIntent'>[],
): WishItem[] {
  const scores = new Map<number, number[]>()
  for (const { experienceId, retryIntent } of checkins) {
    if (experienceId === undefined || retryIntent === null) continue
    scores.set(experienceId, [...(scores.get(experienceId) ?? []), retryIntent])
  }
  return experiences
    .flatMap((experience) => {
      const own = scores.get(experience.id)
      if (!own) return []
      const mean = own.reduce((sum, n) => sum + n, 0) / own.length
      return [{ experience, score: Math.round(mean * 10) / 10 }]
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.experience.doneDate.localeCompare(a.experience.doneDate) ||
        b.experience.id - a.experience.id,
    )
}
