// 첫 화면(후크 문장)과 마지막 화면(입자 분해 마무리)의 스크롤 진행도 순수 함수. DOM 없이 테스트한다.
// 핵심 규칙: 보이는 모양은 진행도 p 만으로 정해진다. 한 번 나온 것을 기억해 두지 않으므로 스크롤을 올리면 그대로 되감겨 사라진다.

export type Range = [number, number]

/** 구간 [a, b] 안에서의 진행(0~1). 앞은 0, 뒤는 1 로 고정. 끝으로 갈수록 느려지는 곡선(easeOutCubic). */
export function rangeProgress(p: number, [a, b]: Range): number {
  const t = Math.min(1, Math.max(0, (p - a) / (b - a)))
  return 1 - (1 - t) ** 3
}

/**
 * 섹션 진행도 0~1. 섹션 윗변이 화면 높이의 lead 배 지점까지 올라오면 0, 마지막 한 화면이 고정된 채 끝까지 스크롤하면 1.
 * lead 를 둬서 고정되기 전(화면 아래에서 올라오는 중)부터 연출이 시작된다.
 */
export function sectionProgress(top: number, height: number, vh: number, lead: number): number {
  const total = height - vh + lead * vh
  if (total <= 0) return 0
  return Math.min(1, Math.max(0, (lead * vh - top) / total))
}

// ── 후크 문장 ─────────────────────────────────────────────────────────

export interface HookLine {
  enter: Range
  /** 사라지는 구간. null 이면 구간이 끝날 때까지 남는다(섹션이 지나가며 함께 올라간다). */
  exit: Range | null
}

/** 첫 화면 고정 구간 높이(vh)와 연출 시작 위치(0 = 맨 위에서 시작: 처음 열었을 때 첫 문장이 이미 보인다) */
export const HOOK_VH = 330
export const HOOK_LEAD = 0

/**
 * 0 "경험을 쌓았는데," · 1 "방향은 아직인가요?" → 사라지고
 * 2 "이제, 내 경험에서" · 3 "가능성을 발견해보세요." · 4 보조 문구 가 이어서 나온다. 마지막 정지 구간(0.68~1)에서 읽을 시간을 준다.
 */
export const HOOK_LINES: HookLine[] = [
  { enter: [-0.08, 0], exit: [0.34, 0.42] },
  { enter: [-0.08, 0], exit: [0.36, 0.44] },
  { enter: [0.46, 0.54], exit: null },
  { enter: [0.5, 0.58], exit: null },
  { enter: [0.6, 0.68], exit: null },
]

/** 질문 아래 한 줄 부제(서비스가 무엇인지 첫 화면에서 말한다). 질문(0·1번 줄)과 함께 보이고 함께 사라진다. */
export const HOOK_SUB: HookLine = { enter: [-0.08, 0], exit: [0.34, 0.42] }

/** "Scroll" 안내: 처음에만 보이고 스크롤을 시작하면 사라진다 */
export const HOOK_HINT: HookLine = { enter: [-0.08, 0], exit: [0.03, 0.09] }

export interface HookState {
  alpha: number
  /** 세로 위치: 1 = 한 줄 높이만큼 아래(들어오기 전), 0 = 제자리, -1 = 한 줄 높이만큼 위(나간 뒤) */
  y: number
}

export function hookLine(p: number, line: HookLine): HookState {
  const e = rangeProgress(p, line.enter)
  const x = line.exit ? rangeProgress(p, line.exit) : 0
  return { alpha: e * (1 - x), y: 1 - e - x }
}

// ── 마지막 화면: 입자가 모여 "시작"이 되고 CTA 가 나온다 ───────────────────

export const FINALE_VH = 250
export const FINALE_LEAD = 0.7

const FINALE_ASSEMBLE: Range = [0, 0.5]
const FINALE_CTA: Range = [0.56, 0.76]

/** 입자 분해 정도: 1 = 흩어짐, 0 = 글자 모양. 진행도가 줄면 다시 흩어진다. */
export function finaleDissolve(q: number): number {
  return 1 - rangeProgress(q, FINALE_ASSEMBLE)
}

/** CTA 등장 정도(0~1) */
export function finaleCta(q: number): number {
  return rangeProgress(q, FINALE_CTA)
}
