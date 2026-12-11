// AI 대기 문구는 실제 진행 단계가 아니다. 서버가 진행 단계를 알려 주지 않으므로 "읽고 있어요 → 비교하고 있어요 → 정리하고 있어요"처럼
// 진행을 흉내 내는 문구는 쓰지 않는다(실제 처리와 어긋나 보일 수 있다). 대신 무엇을 만드는 중인지와 걸리는 시간의 추정만 한 줄로 알린다.
// 실측: 직무 비교·공고 도우미는 몇 초(약 6초), 실패 응답은 15초 안팎이라 "보통 몇 초에서 30초쯤"으로 적는다.
export const STAGE_START_MS = 3000
export const STAGE_STEP_MS = 4000

/** 시작한 지 elapsedMs 가 지났을 때 보일 문구 번호. 3초 전은 -1(아직 안 보임). 문구가 여럿이면 이후 4초마다 한 칸, 마지막에서 멈춘다(지금은 한 줄뿐이라 0 에서 멈춘다). */
export function stageIndexAt(elapsedMs: number, count: number): number {
  if (count <= 0 || elapsedMs < STAGE_START_MS) return -1
  return Math.min(count - 1, Math.floor((elapsedMs - STAGE_START_MS) / STAGE_STEP_MS))
}

export const WAIT_ESTIMATE = '보통 몇 초에서 30초쯤 걸려요'

// 작업 종류별 대기 문구(한 줄). 3초가 지나도 끝나지 않을 때만 보인다.
export const AI_STAGES = {
  analysis: [`AI가 내 기록을 바탕으로 정리하고 있어요. ${WAIT_ESTIMATE}`],
  posting: [`AI가 공고와 내 기록을 바탕으로 정리하고 있어요. ${WAIT_ESTIMATE}`],
  coverReview: [`AI가 글을 살펴보고 정리하고 있어요. ${WAIT_ESTIMATE}`],
  experiment: [`AI가 내 기록을 바탕으로 제안을 만들고 있어요. ${WAIT_ESTIMATE}`],
  retro: [`AI가 회고를 바탕으로 코칭을 만들고 있어요. ${WAIT_ESTIMATE}`],
  jobCompare: [`AI가 두 직무를 견주어 정리하고 있어요. ${WAIT_ESTIMATE}`],
} as const
