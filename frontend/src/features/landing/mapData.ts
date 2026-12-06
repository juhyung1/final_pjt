/** 랜딩(WF01) 직무 지도 예시 그림의 좌표. 값은 Figma 프레임 "경험 근거 × 다시 해보고 싶은 정도"의 점 위치다(보이는 예시 그림이라 서버 값이 아니다). */
export interface MapPoint {
  label: string
  x: number
  y: number
  halo: number // 바깥 원 지름
  tone: 'primary' | 'purple' | 'slate'
  labelTone?: 'primary' | 'ink'
}

export interface MapLayout {
  width: number
  height: number
  plot: { x: number; y: number; w: number; h: number }
  points: MapPoint[]
  trace?: { from: [number, number]; to: [number, number] }
}

export const HERO_MAP: MapLayout = {
  width: 607,
  height: 377,
  plot: { x: 82, y: 71, w: 470, h: 231 },
  points: [
    { label: '백엔드', x: 481.5, y: 119.5, halo: 32, tone: 'primary', labelTone: 'primary' },
    { label: 'QA', x: 368.7, y: 202.7, halo: 23, tone: 'purple', labelTone: 'ink' },
    { label: '데이터', x: 237.1, y: 241.9, halo: 23, tone: 'slate', labelTone: 'ink' },
  ],
  trace: { from: [420.4, 163.4], to: [481.5, 119.5] },
}

export const WIDE_MAP: MapLayout = {
  width: 744,
  height: 376,
  plot: { x: 82, y: 71, w: 607, h: 230 },
  points: [
    { label: '백엔드', x: 519, y: 163, halo: 23, tone: 'purple', labelTone: 'primary' },
    { label: 'QA', x: 452.3, y: 202.1, halo: 32, tone: 'primary', labelTone: 'primary' },
    { label: '데이터', x: 282.3, y: 241.2, halo: 23, tone: 'slate', labelTone: 'ink' },
  ],
}
