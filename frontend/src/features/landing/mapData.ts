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

/** 체험 구역의 예시 경험 이름과 시점 이름. 고른 칸의 번호로 exampleMap 을 부른다. */
export const EXAMPLE_EXPERIENCES = ['로그인 API 구현', '릴리스 전 기능 점검'] as const
export const EXAMPLE_POINTS = ['첫 분석', '회고 후'] as const

type Spot = [number, number]
// 예시 경험(행) × 시점(열)마다 [백엔드, QA, 데이터]의 점 위치와 가장 가까운 직무(0 백엔드 · 1 QA · 2 데이터).
// 체험용 가짜 값이라 서버 값이 아니다. 비로그인 체험 기능이 생기면 실제 분석 값으로 바꾼다(docs 임시 처리 목록).
const EXAMPLE_SPOTS: { spots: [Spot, Spot, Spot]; lead: 0 | 1 | 2; note: string }[][] = [
  [
    {
      spots: [
        [519, 163],
        [452.3, 202.1],
        [282.3, 241.2],
      ],
      lead: 0,
      note: '백엔드 요청의 입력과 응답을 구현한 기록이 있어요.',
    },
    {
      spots: [
        [519, 163],
        [452.3, 202.1],
        [282.3, 241.2],
      ],
      lead: 1,
      note: '실험 뒤 확인한 작업 근거가 더해졌어요.',
    },
  ],
  [
    {
      spots: [
        [480, 215],
        [330, 150],
        [250, 262],
      ],
      lead: 1,
      note: '출시 전에 기능을 점검한 기록은 QA 쪽에 더 가까워요.',
    },
    {
      spots: [
        [500, 200],
        [470, 120],
        [270, 245],
      ],
      lead: 1,
      note: '점검 결과를 정리한 회고가 더해져 QA 점이 올라갔어요.',
    },
  ],
]

const ROLE_NAMES = ['백엔드', 'QA', '데이터'] as const
const NON_LEAD_TONES: MapPoint['tone'][] = ['purple', 'purple', 'slate']

/** 고른 예시 경험·시점의 지도 그림과 가장 가까운 직무 이름, 설명 한 줄. */
export function exampleMap(
  experience: number,
  point: number,
): { layout: MapLayout; role: string; note: string } {
  const example = EXAMPLE_SPOTS[experience]?.[point] ?? EXAMPLE_SPOTS[0]![0]!
  const points = example.spots.map(([x, y], i): MapPoint => {
    const isLead = i === example.lead
    return {
      label: ROLE_NAMES[i]!,
      x,
      y,
      halo: isLead ? 32 : 23,
      tone: isLead ? 'primary' : NON_LEAD_TONES[i]!,
      labelTone: isLead ? 'primary' : 'ink',
    }
  })
  return { layout: { ...WIDE_MAP, points }, role: ROLE_NAMES[example.lead], note: example.note }
}
