/** 처리 중 표시를 늦게 띄우는 값의 기본 지연(ms). 이보다 빨리 끝나는 요청에는 스피너를 깜빡이지 않는다. */
export const LOADING_INDICATOR_DELAY = 300

/**
 * 지연 플래그의 순수 규칙. source 가 true 가 되고 delay 가 지나야 true 이고, source 가 false 가 되면 즉시 false 이다.
 * 반환 값은 "지금부터 몇 ms 뒤에 켜야 하는가"(null 이면 타이머 없이 현재 값 그대로).
 */
export function delayedFlagPlan(
  source: boolean,
  delay: number,
): { value: boolean; wait: number | null } {
  if (!source) return { value: false, wait: null }
  if (delay <= 0) return { value: true, wait: null }
  return { value: false, wait: delay }
}
