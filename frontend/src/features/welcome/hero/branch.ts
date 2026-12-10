// 히어로 "브랜치 재조립" 계산(순수 함수). 그리기는 branchDraw.ts, 프레임 루프는 useBranch.ts 가 맡는다.
// 이야기(로고의 f 줄기 + 가지 + 노드에서 착안): 허공에 떠다니던 점과 경험 태그가 자석에 이끌리듯 모여, 줄기에서 가지가 갈라지고 합쳐지는
// 깔끔한 선과 노드로 다시 조립된다. 점은 선 위로 흡수되며 선이 그려지고, 태그는 노드 라벨로 자리 잡거나 가지 위에서 사라진다.
// 모든 값은 (경과 시간, 시드, 포인터)로만 정해진다. 같은 입력이면 같은 출력이다.
// 설계 좌표계: 가로·세로 0~100, y 는 아래로 증가(SVG 와 같다).

export type Pt = [number, number]

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}
export function smoothstep(t: number): number {
  const x = clamp(t, 0, 1)
  return x * x * (3 - 2 * x)
}
export function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1)
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
}

export function seededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ── 진입 모션(Staggered Entrance) ─────────────────────────────────────
// 메인 카피 첫 줄 → 둘째 줄 → 서브 카피 → CTA 순서로 0.15초 간격. 아래에서 위로 16px 떠오른다.

export const ENTRANCE_EASE = 'cubic-bezier(0.16, 1, 0.3, 1)'
export const ENTRANCE_RISE_PX = 16
export const ENTRANCE_DURATION = 0.9
export const ENTRANCE_BASE = 0.1
export const ENTRANCE_GAP = 0.15
/** i 번째 요소(0 = H1 첫 줄, 1 = H1 둘째 줄, 2 = 서브 카피, 3 = CTA)의 시작 지연(초) */
export function entranceDelay(index: number): number {
  return ENTRANCE_BASE + ENTRANCE_GAP * index
}

// ── 형상(설계 좌표) ───────────────────────────────────────────────────

type Seg = { kind: 'L'; to: Pt } | { kind: 'C'; c1: Pt; c2: Pt; to: Pt }

interface PathSpec {
  start: Pt
  segs: Seg[]
  /** 시작·끝에 놓이는 노드 번호 */
  startNode: number
  endNode: number
}

/**
 * 줄기(master, 왼쪽 아래에서 올라와 위에서 오른쪽으로 꺾임) + 두 feature 가지(0~2번, 진입 때 조립됨) +
 * 스크롤로 그려지는 머지 연결선 둘(3~4번): feature/기획 → feature/코드리뷰 → master. 로고의 f 와 같은 둥근 꺾임을 쓴다.
 */
const PATH_SPECS: PathSpec[] = [
  {
    start: [12, 96],
    segs: [
      { kind: 'L', to: [12, 38] },
      { kind: 'C', c1: [12, 22], c2: [20, 14], to: [36, 14] },
      { kind: 'L', to: [88, 14] },
    ],
    startNode: 3,
    endNode: 0,
  },
  {
    start: [12, 62],
    segs: [
      { kind: 'C', c1: [12, 53], c2: [19, 46], to: [30, 46] },
      { kind: 'L', to: [74, 46] },
    ],
    startNode: 4,
    endNode: 1,
  },
  {
    start: [12, 80],
    segs: [
      { kind: 'C', c1: [12, 72], c2: [18, 66], to: [28, 66] },
      { kind: 'L', to: [60, 66] },
    ],
    startNode: 5,
    endNode: 2,
  },
  {
    start: [60, 66],
    segs: [{ kind: 'C', c1: [70, 66], c2: [74, 60], to: [74, 46] }],
    startNode: 2,
    endNode: 1,
  },
  {
    start: [74, 46],
    segs: [{ kind: 'C', c1: [74, 32], c2: [88, 30], to: [88, 14] }],
    startNode: 1,
    endNode: 0,
  },
]
export const PATH_COUNT = PATH_SPECS.length
/** 진입 때 점이 모여 조립되는 경로 수(0~2번). 3번 이후 머지 연결선은 스크롤로 그려진다. */
export const ASSEMBLY_PATHS = 3

export type NodeKind = 'main' | 'end' | 'base' | 'dot'
export interface NodeSpec {
  pos: Pt
  kind: NodeKind
  /** 노드 라벨로 정착하는 태그(없으면 null) */
  label: string | null
}
export const NODES: NodeSpec[] = [
  { pos: [88, 14], kind: 'main', label: '#데이터분석' },
  { pos: [74, 46], kind: 'end', label: '#코드리뷰' },
  { pos: [60, 66], kind: 'end', label: '#기획' },
  { pos: [12, 96], kind: 'base', label: '#팀리딩' },
  { pos: [12, 62], kind: 'dot', label: null },
  { pos: [12, 80], kind: 'dot', label: null },
]
export const MAIN_NODE = 0
/** 노드 반지름(설계 좌표) */
export const NODE_R: Record<NodeKind, number> = { main: 2.6, end: 1.9, base: 1.5, dot: 0.8 }

/** 라벨이 없는 태그: 모여들어 가지 위에서 작아지며 사라진다 */
export const EXTRA_TAGS = ['#문서화', '#실험', '#회고', '#협업']

export interface FlatPath {
  /** 설계 좌표 점들 */
  pts: Pt[]
  /** 각 점까지의 누적 길이 비율(0~1) */
  cum: number[]
  length: number
  startNode: number
  endNode: number
}

function bez(a: Pt, b: Pt, c: Pt, d: Pt, t: number): Pt {
  const u = 1 - t
  return [
    a[0] * u * u * u + 3 * b[0] * u * u * t + 3 * c[0] * u * t * t + d[0] * t * t * t,
    a[1] * u * u * u + 3 * b[1] * u * u * t + 3 * c[1] * u * t * t + d[1] * t * t * t,
  ]
}

/** 선분·곡선을 약 1.5 단위 간격의 점으로 편다(노드 기울기로 선이 휘도록 직선도 잘게 나눈다). */
export function flatten(spec: PathSpec): FlatPath {
  const pts: Pt[] = [spec.start]
  let cur = spec.start
  for (const seg of spec.segs) {
    if (seg.kind === 'L') {
      const n = Math.max(2, Math.ceil(Math.hypot(seg.to[0] - cur[0], seg.to[1] - cur[1]) / 1.5))
      for (let i = 1; i <= n; i += 1)
        pts.push([lerp(cur[0], seg.to[0], i / n), lerp(cur[1], seg.to[1], i / n)])
    } else {
      const n = 24
      for (let i = 1; i <= n; i += 1) pts.push(bez(cur, seg.c1, seg.c2, seg.to, i / n))
    }
    cur = seg.to
  }
  const acc = [0]
  for (let i = 1; i < pts.length; i += 1) {
    acc.push(acc[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]))
  }
  const length = acc[acc.length - 1]!
  return {
    pts,
    cum: acc.map((v) => v / length),
    length,
    startNode: spec.startNode,
    endNode: spec.endNode,
  }
}

export const PATHS: FlatPath[] = PATH_SPECS.map(flatten)

/** 경로 위 u(0~1) 지점 */
export function pathPoint(path: FlatPath, u: number): Pt {
  const x = clamp(u, 0, 1)
  let lo = 0
  let hi = path.cum.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (path.cum[mid]! <= x) lo = mid
    else hi = mid
  }
  const span = path.cum[hi]! - path.cum[lo]! || 1
  const f = (x - path.cum[lo]!) / span
  return [lerp(path.pts[lo]![0], path.pts[hi]![0], f), lerp(path.pts[lo]![1], path.pts[hi]![1], f)]
}

// ── 재조립 시간표 ─────────────────────────────────────────────────────
// 진행도 a(0~1) 하나가 전체를 이끈다. a = (경과 시간 - 시작 지연) / 재조립 시간.

/** 페이지 로드 후 점·태그가 모이기 시작하기까지(초) */
export const ASSEMBLE_START = 0.5
/** 재조립에 걸리는 시간(초) */
export const ASSEMBLE_TIME = 2.8
export function assembleOf(elapsed: number): number {
  return clamp((elapsed - ASSEMBLE_START) / ASSEMBLE_TIME, 0, 1)
}

/** 진입 조립에서 경로(0~2번)마다 선이 그려지는 구간(a 값): 줄기가 먼저, 이어서 가지들이 차례로 */
export const LINE_WINDOWS: Array<[number, number]> = [
  [0.06, 0.58],
  [0.3, 0.7],
  [0.42, 0.8],
]
/** 경로 j 에서 선이 그려진 길이 비율(0~1). 일정한 속도로 그려진다. */
export function lineHead(a: number, j: number): number {
  const [s, e] = LINE_WINDOWS[j]!
  return clamp((a - s) / (e - s), 0, 1)
}
/** 경로 j 의 u 지점을 선이 지나는 때(a 값) */
export function lineTime(j: number, u: number): number {
  const [s, e] = LINE_WINDOWS[j]!
  return s + (e - s) * clamp(u, 0, 1)
}
/** 노드가 나타나기 시작하는 때(a 값): 선이 그 노드에 닿는 순간 */
export function nodeTime(node: number): number {
  for (let j = 0; j < ASSEMBLY_PATHS; j += 1) {
    if (PATHS[j]!.startNode === node) return lineTime(j, 0)
    if (PATHS[j]!.endNode === node) return lineTime(j, 1)
  }
  return 0
}
/** 노드 등장 정도(0~1) */
export function nodeReveal(a: number, node: number): number {
  return smoothstep((a - nodeTime(node)) / 0.1)
}

// ── 점·태그 ───────────────────────────────────────────────────────────

export interface Mover {
  /** 출발 위치(캔버스 안 0~1 비율) */
  start: Pt
  /** 도착할 경로와 위치 */
  path: number
  u: number
  seed: number
  /** 도착 뒤 사라지는지(점·여분 태그) 남는지(라벨 태그) */
  absorb: boolean
}

export function floatOffset(seed: number, t: number, amp: number): Pt {
  return [
    amp * Math.sin(t * (0.35 + 0.3 * ((seed * 7.3) % 1)) + seed * 40),
    amp * Math.cos(t * (0.3 + 0.3 * ((seed * 3.7) % 1)) + seed * 90),
  ]
}

/** 점 하나의 이동 진행(0~1, 부드러운 가감속): 모두 거의 동시에 출발하고 선이 그 지점에 닿는 때 도착한다. */
export function moveProgress(
  a: number,
  m: Pick<Mover, 'path' | 'u' | 'seed'>,
  arrive?: number,
): number {
  const end = arrive ?? lineTime(m.path, m.u)
  const begin = Math.min(0.02 + 0.1 * m.seed, end - 0.25)
  return easeInOutCubic((a - begin) / Math.max(0.05, end - begin))
}
/** 도착 뒤 점이 선으로 흡수되는 정도(0 = 그대로, 1 = 사라짐) */
export function absorbed(a: number, arrive: number): number {
  return smoothstep((a - arrive) / 0.07)
}

/** 자석에 이끌리듯 중심을 지나 휘어지며 모이는 위치(2차 베지어). e=0 이면 출발점, e=1 이면 도착점. */
export function magnetPosition(start: Pt, target: Pt, center: Pt, e: number): Pt {
  const c: Pt = [lerp(center[0], start[0], 0.3), lerp(center[1], start[1], 0.3)]
  const u = 1 - e
  return [
    u * u * start[0] + 2 * u * e * c[0] + e * e * target[0],
    u * u * start[1] + 2 * u * e * c[1] + e * e * target[1],
  ]
}

export interface TagState {
  e: number
  /** 글자 크기 배율: 떠다닐 때 1 → 라벨로 정착하면 0.85, 사라지는 태그는 0.5 */
  scale: number
  alpha: number
}
/** 태그 상태. 라벨 태그는 노드가 나타난 직후 도착해 정착하고, 여분 태그는 가지 위에 닿으면 작아지며 사라진다. */
export function tagState(a: number, m: Mover, labelNode: number | null): TagState {
  if (labelNode !== null) {
    const arrive = nodeTime(labelNode) + 0.06
    const e = moveProgress(a, m, arrive)
    return { e, scale: lerp(1, 0.85, e), alpha: lerp(0.42, 0.9, e) }
  }
  const arrive = lineTime(m.path, m.u)
  const e = moveProgress(a, m, arrive)
  const gone = absorbed(a, arrive)
  return { e, scale: lerp(1, 0.5, Math.max(e * 0.5, gone)), alpha: lerp(0.42, 0.6, e) * (1 - gone) }
}

export const DOT_COUNT_WIDE = 150
export const DOT_COUNT_NARROW = 64
export const TAG_COUNT_NARROW = 4

/** 점과 태그의 출발 위치·도착 지점을 만든다(시드로 정해진다). 점의 약 25% 는 도착하지 않고 배경에 떠다닌다. */
export function makeMovers(
  dots: number,
  extraTags: number,
  seed = 11,
): { dots: Mover[]; ambient: Mover[]; extra: Mover[] } {
  const rand = seededRandom(seed)
  const total = PATHS.slice(0, ASSEMBLY_PATHS).reduce((sum, p) => sum + p.length, 0)
  const pickPath = () => {
    let r = rand() * total
    for (let j = 0; j < ASSEMBLY_PATHS; j += 1) {
      r -= PATHS[j]!.length
      if (r <= 0) return j
    }
    return ASSEMBLY_PATHS - 1
  }
  const make = (absorb: boolean): Mover => ({
    start: [0.04 + rand() * 0.94, 0.04 + rand() * 0.92],
    path: pickPath(),
    u: 0.04 + rand() * 0.92,
    seed: rand(),
    absorb,
  })
  const ambientCount = Math.round(dots * 0.25)
  return {
    dots: Array.from({ length: dots - ambientCount }, () => make(true)),
    ambient: Array.from({ length: ambientCount }, () => make(false)),
    extra: Array.from({ length: extraTags }, () => make(true)),
  }
}

// ── 장면 배치 ─────────────────────────────────────────────────────────

export interface Box {
  x: number
  y: number
  size: number
}
/** 캔버스(w x h) 안에서 형상이 놓이는 정사각형. */
export function sceneBox(w: number, h: number): Box {
  const narrow = w < 700
  const size = narrow ? Math.min(w * 0.7, h * 0.84) : Math.min(w * 0.66, h * 0.74)
  // 형상은 세로로 14~96 구간을 쓰므로 위로 조금 올리고, 가로는 제목과 겹치지 않게 오른쪽으로 둔다.
  return {
    x: (w - size) / 2 + size * (narrow ? -0.04 : 0.02),
    y: (h - size) / 2 - size * 0.04,
    size,
  }
}
export function toCanvas(box: Box, p: Pt): Pt {
  return [box.x + (p[0] / 100) * box.size, box.y + (p[1] / 100) * box.size]
}

// ── 마우스: 노드 기울기(스프링) ───────────────────────────────────────

export interface Spring {
  x: number
  y: number
  vx: number
  vy: number
}
/** 탄성 있는 스프링 한 걸음(반개 암시적 오일러). 감쇠비 약 0.58 이라 살짝 출렁이고 곧 가라앉는다. dt 는 1/30 초로 제한한다. */
export function springStep(s: Spring, target: Pt, dt: number, k = 170, c = 15): Spring {
  const h = Math.min(dt, 1 / 30)
  const vx = s.vx + (-k * (s.x - target[0]) - c * s.vx) * h
  const vy = s.vy + (-k * (s.y - target[1]) - c * s.vy) * h
  return { x: s.x + vx * h, y: s.y + vy * h, vx, vy }
}

/** 노드가 커서 쪽으로 기울어 가는 목표 이동량(px). 커서가 가까울수록 크고, 멀면 0. 최대 maxPx. */
export function tiltTarget(node: Pt, cursor: Pt | null, reach: number, maxPx: number): Pt {
  if (!cursor) return [0, 0]
  const dx = cursor[0] - node[0]
  const dy = cursor[1] - node[1]
  const dist = Math.hypot(dx, dy)
  if (dist < 1) return [0, 0]
  const strength = maxPx * Math.sqrt(clamp(1 - dist / reach, 0, 1))
  return [(dx / dist) * strength, (dy / dist) * strength]
}

/** 경로 위 u 지점이 따라 움직이는 정도: 시작 노드와 끝 노드 이동량을 부드럽게 섞는다. */
export function pathOffset(start: Pt, end: Pt, u: number): Pt {
  const s = smoothstep(u)
  return [lerp(start[0], end[0], s), lerp(start[1], end[1], s)]
}

// ── 펄스, 빛 스침 ─────────────────────────────────────────────────────

export const PULSE_PERIOD = 2.8
/** 메인 노드에서 퍼지는 파동. t0 이후 경과 시간 t 에서 반지름 배율(1 → 3.4)과 투명도. 두 겹이 반 주기 간격으로 퍼진다. */
export function pulseAt(elapsed: number, layer: number): { grow: number; alpha: number } {
  if (elapsed < 0) return { grow: 0, alpha: 0 }
  const phase =
    ((((elapsed + layer * (PULSE_PERIOD / 2)) % PULSE_PERIOD) + PULSE_PERIOD) % PULSE_PERIOD) /
    PULSE_PERIOD
  return { grow: phase, alpha: 0.38 * (1 - phase) ** 1.6 }
}

export const SHINE_TIME = 1.1
/** 빛 스침: h(0~1)에서 띠의 중심 위치(형상 폭 비율, 왼쪽 밖에서 오른쪽 밖으로)와 세기(처음과 끝에서 0) */
export function shineBand(h: number): { center: number; alpha: number } {
  const x = clamp(h, 0, 1)
  return { center: lerp(-0.25, 1.25, x), alpha: Math.sin(Math.PI * x) }
}

// ── 화면 밖 품질 ──────────────────────────────────────────────────────

export function dprCap(width: number, ratio: number): number {
  return Math.min(ratio || 1, width < 700 ? 1.5 : 2)
}

// ── 스크롤: 커밋이 가지를 따라 흐르고, 가지가 차례로 합쳐져 master 로, 마지막에 직무가 선택된다 ──
// 히어로는 짧은 sticky 구간(약 340vh)이고 p(0~1)는 그 구간의 진행도다. 모든 값은 p 만으로 정해져 되감으면 같은 모양으로 돌아온다.
//   0 ~ 0.08  조립된 브랜치가 머문다
//   0.10 ~ 0.72  커밋 점이 가지를 따라 흐른다 · 0.26 ~ 0.38 feature/기획 이 feature/코드리뷰 와 만나는 연결선 · 0.48 ~ 0.60 그 가지가 master 와 만나는 연결선
//   0.60 ~ 0.80  master 선이 굵어지고 밝아진다 · 0.82 ~ 0.92  직무 선택 확정(끝 노드가 커지고 파동, 라벨 하나) · 0.92 ~ 1  머문다

/** 머지 연결선(3·4번 경로)이 그려지는 p 구간 */
export const CONNECTOR_WINDOWS: Record<number, [number, number]> = {
  3: [0.26, 0.38],
  4: [0.48, 0.6],
}
/** 연결선 j 가 그려진 길이 비율. 연결선이 아닌 경로는 0 */
export function connectorHead(p: number, j: number): number {
  const w = CONNECTOR_WINDOWS[j]
  if (!w) return 0
  return clamp((p - w[0]) / (w[1] - w[0]), 0, 1)
}

interface Stage {
  path: number
  t0: number
  t1: number
}
export interface CommitRoute {
  stages: Stage[]
  /** 이 경로를 흐르는 커밋 점 수(데스크톱) */
  count: number
  /** 점 사이 간격(p 단위): 앞선 점부터 차례로 출발한다 */
  gap: number
}
/** 커밋 점의 이동 경로. 단계 사이에서는 가지 끝(머지 지점)에서 연결선이 그려질 때까지 기다린다. 연결선은 점이 도착하기 전에 먼저 완성된다. */
export const COMMIT_ROUTES: CommitRoute[] = [
  { stages: [{ path: 0, t0: 0.1, t1: 0.58 }], count: 6, gap: 0.014 },
  {
    stages: [
      { path: 1, t0: 0.12, t1: 0.3 },
      { path: 4, t0: 0.62, t1: 0.72 },
    ],
    count: 5,
    gap: 0.012,
  },
  {
    stages: [
      { path: 2, t0: 0.1, t1: 0.28 },
      { path: 3, t0: 0.4, t1: 0.5 },
      { path: 4, t0: 0.62, t1: 0.72 },
    ],
    count: 4,
    gap: 0.012,
  },
]

export interface CommitDot {
  /** 지금 따라가는 경로 번호(없으면 아직 출발 전이거나 흡수됨) */
  path: number
  u: number
  alpha: number
}
/** 커밋 점 하나의 상태. stag 는 점마다 다른 출발 지연(p 단위). 시작 전과 끝난 뒤에는 alpha 0. */
export function commitDot(p: number, stages: Stage[], stag: number): CommitDot {
  const q = p - stag
  const first = stages[0]!
  const last = stages[stages.length - 1]!
  if (q <= first.t0 - 0.03) return { path: first.path, u: 0, alpha: 0 }
  const fadeIn = smoothstep((q - (first.t0 - 0.03)) / 0.03)
  if (q >= last.t1) {
    const out = 1 - smoothstep((q - last.t1) / 0.03)
    return { path: last.path, u: 1, alpha: out }
  }
  let cur = first
  for (const st of stages) {
    if (q >= st.t0) cur = st
  }
  const u = smoothstep((q - cur.t0) / (cur.t1 - cur.t0))
  return { path: cur.path, u, alpha: fadeIn }
}

/** 한 경로의 모든 커밋 점(모바일은 절반 정도만) */
export function commitDots(p: number, narrow: boolean): CommitDot[] {
  const out: CommitDot[] = []
  for (const route of COMMIT_ROUTES) {
    const n = narrow ? Math.max(2, Math.ceil(route.count / 2)) : route.count
    for (let i = 0; i < n; i += 1)
      out.push(commitDot(p, route.stages, i * route.gap * (route.count / n)))
  }
  return out
}

/** 머지 순간 노드 링이 한 번 반짝이는 때(p)와 노드 번호: 연결선이 완성되는 순간 */
export const MERGE_FLASHES: Array<{ node: number; t: number }> = [
  { node: 1, t: CONNECTOR_WINDOWS[3]![1] },
  { node: 0, t: CONNECTOR_WINDOWS[4]![1] },
]
export const FLASH_SPAN = 0.07
/** 노드 번호의 머지 반짝임: 링이 퍼지며 옅어진다. 해당 없으면 alpha 0 */
export function mergeFlash(p: number, node: number): { grow: number; alpha: number } {
  const f = MERGE_FLASHES.find((m) => m.node === node)
  if (!f) return { grow: 0, alpha: 0 }
  const x = (p - f.t) / FLASH_SPAN
  if (x < 0 || x > 1) return { grow: 0, alpha: 0 }
  return { grow: x, alpha: 0.6 * (1 - x) ** 1.5 }
}

/** master 선이 굵어지고 밝아지는 정도 */
export function masterGlow(p: number): number {
  return smoothstep((p - 0.6) / 0.2)
}
/** 합쳐진 feature 가지·연결선이 옅어지는 정도(1 = 그대로, 0.55 까지) */
export function branchStrength(p: number): number {
  return 1 - 0.45 * smoothstep((p - 0.64) / 0.2)
}
/** 직무 선택 확정 정도(끝 노드가 커지고 로고 블루로 확정) */
export function selectOf(p: number): number {
  return smoothstep((p - 0.82) / 0.1)
}
/** 선택 순간 한 번 퍼지는 큰 링 */
export function selectBurst(p: number): { grow: number; alpha: number } {
  const x = (p - 0.82) / 0.12
  if (x < 0 || x > 1) return { grow: 0, alpha: 0 }
  return { grow: x, alpha: 0.5 * (1 - x) ** 1.4 }
}

// ── 라벨(가지 이름) ───────────────────────────────────────────────────

export interface ScrollLabel {
  text: string
  /** 붙는 노드 번호, 노드 없이 선 위에 놓이면 -1 */
  node: number
  /** node 가 -1 일 때의 설계 좌표(글자 가운데 기준) */
  at?: Pt
  kind: 'branch' | 'chip'
  fadeIn: [number, number]
  fadeOut: [number, number] | null
}
/** 동시에 보이는 라벨이 5개를 넘지 않도록 시간대를 나눈다(진입 태그 4개는 p 0.1~0.22 에 사라진다). */
export const SCROLL_LABELS: ScrollLabel[] = [
  { text: 'feature/기획', node: 2, kind: 'branch', fadeIn: [0.2, 0.3], fadeOut: [0.54, 0.64] },
  { text: 'feature/코드리뷰', node: 1, kind: 'branch', fadeIn: [0.22, 0.32], fadeOut: [0.6, 0.7] },
  { text: 'master', node: -1, at: [50, 9], kind: 'branch', fadeIn: [0.3, 0.4], fadeOut: null },
  { text: '직무 선택', node: 0, kind: 'chip', fadeIn: [0.86, 0.94], fadeOut: null },
]
export function labelAlpha(p: number, l: Pick<ScrollLabel, 'fadeIn' | 'fadeOut'>): number {
  const a = smoothstep((p - l.fadeIn[0]) / (l.fadeIn[1] - l.fadeIn[0]))
  const o = l.fadeOut ? smoothstep((p - l.fadeOut[0]) / (l.fadeOut[1] - l.fadeOut[0])) : 0
  return a * (1 - o)
}
/** 진입 때 정착한 경험 태그(#기획 등)가 스크롤 초반에 사라지는 정도(1 = 보임) */
export function tagFade(p: number): number {
  return 1 - smoothstep((p - 0.1) / 0.12)
}

/** 동작 줄이기에서 보여 줄 진행도: master 로 합쳐지고 직무가 선택된 최종 상태 */
export const STATIC_PROGRESS = 1
/** 히어로 sticky 구간 높이(vh). 정지 구간을 포함해 여유 있게 */
export const HERO_VH = 340
