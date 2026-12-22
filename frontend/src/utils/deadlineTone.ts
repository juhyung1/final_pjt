/** 남은 날 수에 따른 강조: 당일·하루 전은 빨강(danger), 5일 전부터 파랑(primary), 그 밖은 중립. 색만으로 말하지 않고 D-n 글자를 늘 함께 보여 준다. */
export type DeadlineTone = 'danger' | 'primary' | 'neutral'

const DANGER_DAYS = 1
const SOON_DAYS = 5

export function deadlineTone(daysLeft: number): DeadlineTone {
  if (daysLeft < 0) return 'neutral'
  if (daysLeft <= DANGER_DAYS) return 'danger'
  return daysLeft <= SOON_DAYS ? 'primary' : 'neutral'
}
