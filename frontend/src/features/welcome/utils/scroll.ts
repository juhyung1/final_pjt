// 랜딩 안에서 자리를 옮기는 스크롤의 시간과 속도 곡선(순수 함수).

/** 옮기는 데 걸리는 시간(초). 멀수록 길지만 너무 오래 기다리지 않게 상한(기본 2.4초)에서 멈춘다. */
export function scrollSeconds(distance: number, viewport: number, maxSeconds = 2.4): number {
  return Math.min(maxSeconds, 0.7 + 0.5 * (Math.abs(distance) / Math.max(1, viewport)))
}

/** 천천히 출발해 천천히 멈춘다(easeInOutSine). */
export const easeInOut = (t: number) => (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, t)))) / 2
