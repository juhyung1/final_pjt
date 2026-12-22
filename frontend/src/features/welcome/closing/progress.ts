// 랜딩의 시간 기반 연출 계산(순수 함수, DOM 없음). 예전에는 스크롤 진행도로 후크 문장·마무리를 움직였지만
// 이제는 열자마자 / 화면에 들어오자마자 시간으로 재생한다.

export type Range = [number, number]

/** 구간 [a, b] 안에서의 진행(0~1). 앞은 0, 뒤는 1 로 고정. 끝으로 갈수록 느려지는 곡선(easeOutCubic). */
export function rangeProgress(p: number, [a, b]: Range): number {
  const t = Math.min(1, Math.max(0, (p - a) / (b - a)))
  return 1 - (1 - t) ** 3
}

/** 마무리 입자 글자: 화면에 들어온 뒤 FINALE_DELAY 초 쉬고 FINALE_TIME 초 동안 흩어진 점이 모여 글자가 된다. */
export const FINALE_DELAY = 0.15
export const FINALE_TIME = 1.8

/** 입자 분해 정도: 1 = 흩어짐, 0 = 글자 모양. `since` 는 마무리가 화면에 들어온 뒤 경과 시간(초). */
export function finaleDissolve(since: number): number {
  return 1 - rangeProgress(since, [FINALE_DELAY, FINALE_DELAY + FINALE_TIME])
}

/** 입자마다 출발이 다른 정도. 모두 함께 움직이면 흩어진 네모가 그대로 줄어드는 모양이 된다. */
const STAGGER = 1.2

/** 입자 하나의 분해 정도. 전체 분해 정도 `e` 가 줄어들 때 `late`(0~1)가 큰 입자일수록 늦게 출발한다. */
export function particleDissolve(e: number, late: number): number {
  const p = Math.min(1, Math.max(0, (1 - e) * (1 + STAGGER) - late * STAGGER))
  return 1 - p * p * (3 - 2 * p)
}
