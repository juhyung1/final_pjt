// 마이페이지 "학습 단계"의 선택지(Figma S-03: 입문·기초 학습·프로젝트·취업 준비). 서버의 learningStage 는 자유 문자열(50자)이라
// 이 네 값 중 하나를 그대로 저장한다. 서버 값이 이 네 개가 아니면(옛 자유 입력) 어느 칸도 켜지지 않고 문구만 그대로 둔다.
export const LEARNING_STAGES = ['입문', '기초 학습', '프로젝트', '취업 준비'] as const

/** 현재 단계의 위치(0~3). 목록에 없으면 -1. */
export function stageIndex(stage: string | null | undefined): number {
  return LEARNING_STAGES.findIndex((name) => name === stage)
}
