// S-18 직무 상세 카드 규칙. Vue 를 불러오지 않는 순수 함수라 노드 테스트로 확인한다.
import type { CareerNet } from '@/types/jobRole'

/** 커리어넷 카드는 보여 줄 글(직업명이나 설명)이 있을 때만 그린다. 비면 빈 카드를 두지 않는다. */
export function hasCareernetContent(
  careernet: CareerNet | null | undefined,
): careernet is CareerNet {
  return Boolean(careernet && (careernet.summary.trim() || careernet.jobName.trim()))
}

/** 출처 카드 아래 안내. 커리어넷 설명이 실제로 보일 때만 커리어넷을 말한다. */
export function jobSourceNote(hasCareernet: boolean): string {
  return hasCareernet
    ? '공공데이터(NCS)와 커리어넷 정보를 바탕으로 보여 줘요. 실제 채용 요건과 다를 수 있어요.'
    : '공공데이터(NCS) 정보를 바탕으로 보여 줘요. 실제 채용 요건과 다를 수 있어요.'
}
