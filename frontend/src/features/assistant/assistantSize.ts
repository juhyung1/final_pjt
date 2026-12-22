// 챗봇 패널 크기 규칙(순수 함수). 패널은 화면 오른쪽 아래에 붙어 있어서 왼쪽 위 모서리를 왼쪽·위로 끌면 커진다.
// 모바일(md 미만)은 화면 폭을 다 쓰므로 이 크기를 쓰지 않는다.
export interface PanelSize {
  width: number
  height: number
}

/** Figma "챗봇 / 패널" 380×560 */
export const DEFAULT_PANEL_SIZE: Readonly<PanelSize> = { width: 380, height: 560 }
/** 입력칸·보내기 버튼과 말풍선이 줄어들지 않고 보이는 가장 작은 크기 */
export const MIN_PANEL_SIZE: Readonly<PanelSize> = { width: 320, height: 360 }
/** 화면 가장자리에 남길 여백. 가로는 오른쪽 32 + 스크롤바 + 왼쪽 여유, 세로는 아래 32 + 위 여유 */
export const PANEL_EDGE_GAP: Readonly<PanelSize> = { width: 64, height: 48 }
/** 방향키 한 번에 바뀌는 크기 */
export const PANEL_KEY_STEP = 20

const between = (value: number, min: number, max: number) =>
  Math.round(Math.min(Math.max(value, min), Math.max(min, max)))

/** 최소 크기보다 작거나 화면 밖으로 나가지 않게 맞춘다. */
export function clampPanelSize(size: PanelSize, viewport: PanelSize): PanelSize {
  return {
    width: between(size.width, MIN_PANEL_SIZE.width, viewport.width - PANEL_EDGE_GAP.width),
    height: between(size.height, MIN_PANEL_SIZE.height, viewport.height - PANEL_EDGE_GAP.height),
  }
}

/** 왼쪽 위 모서리를 (dx, dy) 만큼 옮겼을 때의 크기. 왼쪽·위(음수)로 갈수록 커진다. */
export function dragPanelSize(
  start: PanelSize,
  dx: number,
  dy: number,
  viewport: PanelSize,
): PanelSize {
  return clampPanelSize({ width: start.width - dx, height: start.height - dy }, viewport)
}

/** 방향키로 모서리를 옮기는 거리. 방향키가 아니면 null. */
export function panelKeyMove(key: string): { dx: number; dy: number } | null {
  switch (key) {
    case 'ArrowLeft':
      return { dx: -PANEL_KEY_STEP, dy: 0 }
    case 'ArrowRight':
      return { dx: PANEL_KEY_STEP, dy: 0 }
    case 'ArrowUp':
      return { dx: 0, dy: -PANEL_KEY_STEP }
    case 'ArrowDown':
      return { dx: 0, dy: PANEL_KEY_STEP }
    default:
      return null
  }
}

/** 저장해 둔 크기를 읽는다. 없거나 모양이 다르면 null. */
export function parsePanelSize(raw: string | null): PanelSize | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as Partial<PanelSize> | null
    const { width, height } = value ?? {}
    return Number.isFinite(width) && Number.isFinite(height)
      ? { width: Number(width), height: Number(height) }
      : null
  } catch {
    return null
  }
}

/** 패널에 줄 CSS 변수. 창을 줄여도 화면 밖으로 나가지 않게 여백을 뺀 값과 비교한다. */
export function panelSizeStyle(size: PanelSize): Record<string, string> {
  return {
    '--assistant-width': `min(${size.width}px, calc(100vw - ${PANEL_EDGE_GAP.width}px))`,
    '--assistant-height': `min(${size.height}px, calc(100dvh - ${PANEL_EDGE_GAP.height}px))`,
  }
}
