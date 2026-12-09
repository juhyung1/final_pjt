// AI 대기 단계 문구는 실제 진행률이 아니라 시간으로만 바꾼다(서버가 진행 단계를 알려 주지 않는다).
export const STAGE_START_MS = 3000
export const STAGE_STEP_MS = 4000

/** 시작한 지 elapsedMs 가 지났을 때 보일 단계 번호. 3초 전은 -1(아직 안 보임), 이후 4초마다 한 칸, 마지막 단계에서 멈춘다. */
export function stageIndexAt(elapsedMs: number, count: number): number {
  if (count <= 0 || elapsedMs < STAGE_START_MS) return -1
  return Math.min(count - 1, Math.floor((elapsedMs - STAGE_START_MS) / STAGE_STEP_MS))
}

// 작업 종류별 대기 문구. 실제 단계와 일치하지 않고 "무엇을 하는 중인지" 감을 주는 안내다.
export const AI_STAGES = {
  analysis: ['기록을 읽고 있어요', '역량을 비교하고 있어요', '결과를 정리하고 있어요'],
  posting: ['공고를 읽고 있어요', '요구 역량을 비교하고 있어요', '결과를 정리하고 있어요'],
  coverReview: [
    '문항과 글을 읽고 있어요',
    '근거와 표현을 살펴보고 있어요',
    '첨삭을 정리하고 있어요',
  ],
  experiment: ['내 기록을 읽고 있어요', '맞는 실험을 고르고 있어요', '제안을 정리하고 있어요'],
  retro: ['회고 내용을 읽고 있어요', '실험 결과와 비교하고 있어요', '코칭을 정리하고 있어요'],
  jobCompare: [
    '두 직무의 근거를 읽고 있어요',
    '하는 일과 역량을 견주고 있어요',
    '결과를 정리하고 있어요',
  ],
} as const
