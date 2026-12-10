// 히어로 브랜치 그리기(Canvas 2D). 계산은 branch.ts 의 순수 함수가 하고, 여기서는 받은 값으로 그리기만 한다.
// 얇은 선(1.5~2px, 라운드 캡, 끝으로 갈수록 블루 그라데이션) + 노드(얇은 링 + 코어) + 떠다니는 점·태그. 새 패키지 없이 Canvas 2D 만 쓴다.

import {
  EXTRA_TAGS,
  MAIN_NODE,
  NODES,
  NODE_R,
  PATHS,
  DOT_COUNT_NARROW,
  DOT_COUNT_WIDE,
  absorbed,
  clamp,
  floatOffset,
  lerp,
  lineHead,
  lineTime,
  magnetPosition,
  makeMovers,
  moveProgress,
  nodeReveal,
  nodeTime,
  pathOffset,
  pathPoint,
  pulseAt,
  sceneBox,
  shineBand,
  tagState,
  toCanvas,
  type Box,
  type Mover,
  type Pt,
  type Spring,
} from './branch'

const BLUE = '#4361ee'

export interface Scene {
  w: number
  h: number
  narrow: boolean
  family: string
  box: Box
  dots: Mover[]
  ambient: Mover[]
  extra: Mover[]
  /** 노드 번호 → 라벨 태그(없으면 undefined) */
  labels: Array<Mover | undefined>
  springs: Spring[]
}

/** 캔버스 크기에 맞춰 장면을 만든다. 모바일은 점과 태그 수를 줄인다. */
export function createScene(w: number, h: number, family: string): Scene {
  const narrow = w < 700
  const m = makeMovers(narrow ? DOT_COUNT_NARROW : DOT_COUNT_WIDE, narrow ? 0 : EXTRA_TAGS.length)
  // 라벨 태그의 출발 위치도 시드로 정한다(점과 같은 난수 계열에서 이어서 뽑지 않고 고정 배치).
  const starts: Pt[] = [
    [0.86, 0.12],
    [0.9, 0.58],
    [0.55, 0.92],
    [0.3, 0.2],
  ]
  const labels = NODES.map((node, i) =>
    node.label ? ({ start: starts[i % starts.length]!, path: 0, u: 0.5, seed: 0.17 + i * 0.21, absorb: false } as Mover) : undefined,
  )
  return {
    w,
    h,
    narrow,
    family,
    box: sceneBox(w, h),
    dots: m.dots,
    ambient: m.ambient,
    extra: m.extra,
    labels,
    springs: NODES.map(() => ({ x: 0, y: 0, vx: 0, vy: 0 })),
  }
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r)
    return
  }
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

export interface FrameInput {
  /** 재조립 진행도 0~1 */
  a: number
  /** 떠다님·반짝임에 쓰는 시간(초). 동작 줄이기에서는 0 */
  time: number
  /** 메인 노드가 나타난 뒤 흐른 시간(초): 펄스 위상 */
  pulseTime: number
  /** 빛 스침 진행 0~1, 진행 중이 아니면 -1 */
  shine: number
  /** 떠다님을 켤지(동작 줄이기에서는 끈다) */
  float: boolean
}

export function drawScene(ctx: CanvasRenderingContext2D, s: Scene, f: FrameInput): void {
  const { w, h, box } = s
  ctx.clearRect(0, 0, w, h)
  const lw = clamp(box.size / 320, 1.5, 2)
  const center: Pt = [box.x + box.size * 0.5, box.y + box.size * 0.5]
  const off = s.springs
  const fl = f.float ? 1 : 0

  // 배경에 떠다니는 점(모이지 않는 것)
  for (const m of s.ambient) {
    const o = floatOffset(m.seed, f.time, 9)
    const x = m.start[0] * w + o[0] * fl
    const y = m.start[1] * h + o[1] * fl
    ctx.fillStyle = `rgba(67, 97, 238, ${0.16 + 0.16 * m.seed})`
    ctx.beginPath()
    ctx.arc(x, y, 1 + 1.1 * m.seed, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  // 선: 점이 닿는 속도에 맞춰 시작에서 끝으로 그려진다. 끝 노드가 기울면 선도 함께 휜다.
  PATHS.forEach((path, j) => {
    const head = lineHead(f.a, j)
    if (head <= 0) return
    const so = off[path.startNode]!
    const eo = off[path.endNode]!
    const first = toCanvas(box, path.pts[0]!)
    const last = toCanvas(box, path.pts[path.pts.length - 1]!)
    const grad = ctx.createLinearGradient(first[0], first[1], last[0], last[1])
    grad.addColorStop(0, 'rgba(140, 160, 255, 0.55)')
    grad.addColorStop(1, BLUE)
    const trace = () => {
      ctx.beginPath()
      for (let i = 0; i < path.pts.length; i += 1) {
        const u = path.cum[i]!
        if (u > head) {
          // 머리 위치를 보간해 마무리
          const prev = i - 1
          const span = u - path.cum[prev]! || 1
          const t = (head - path.cum[prev]!) / span
          const p0 = toCanvas(box, path.pts[prev]!)
          const p1 = toCanvas(box, path.pts[i]!)
          const o = pathOffset([so.x, so.y], [eo.x, eo.y], head)
          ctx.lineTo(lerp(p0[0], p1[0], t) + o[0], lerp(p0[1], p1[1], t) + o[1])
          break
        }
        const p = toCanvas(box, path.pts[i]!)
        const o = pathOffset([so.x, so.y], [eo.x, eo.y], u)
        if (i === 0) ctx.moveTo(p[0] + o[0], p[1] + o[1])
        else ctx.lineTo(p[0] + o[0], p[1] + o[1])
      }
    }
    // 은은한 바깥 번짐 → 본 선
    trace()
    ctx.strokeStyle = 'rgba(67, 97, 238, 0.08)'
    ctx.lineWidth = lw * 3.4
    ctx.stroke()
    trace()
    ctx.strokeStyle = grad
    ctx.lineWidth = lw
    ctx.stroke()
    // 빛 스침: 형상 전체를 가로질러 지나가는 밝은 띠
    if (f.shine >= 0) {
      const band = shineBand(f.shine)
      const cx = box.x + band.center * box.size
      const half = box.size * 0.2
      const g = ctx.createLinearGradient(cx - half, 0, cx + half, 0)
      g.addColorStop(0, 'rgba(214, 224, 255, 0)')
      g.addColorStop(0.5, `rgba(228, 234, 255, ${band.alpha.toFixed(3)})`)
      g.addColorStop(1, 'rgba(214, 224, 255, 0)')
      trace()
      ctx.strokeStyle = g
      ctx.lineWidth = lw * 1.2
      ctx.stroke()
      const g2 = ctx.createLinearGradient(cx - half, 0, cx + half, 0)
      g2.addColorStop(0, 'rgba(67, 97, 238, 0)')
      g2.addColorStop(0.5, `rgba(67, 97, 238, ${(band.alpha * 0.22).toFixed(3)})`)
      g2.addColorStop(1, 'rgba(67, 97, 238, 0)')
      trace()
      ctx.strokeStyle = g2
      ctx.lineWidth = lw * 4
      ctx.stroke()
    }
  })

  // 노드: 얇은 링 + 코어. 커서 쪽으로 기울면 코어가 링 안에서 더 치우친다. 메인 노드는 파동이 퍼진다.
  NODES.forEach((node, i) => {
    const r = nodeReveal(f.a, i)
    if (r <= 0.001) return
    const o = off[i]!
    const base = toCanvas(box, node.pos)
    const x = base[0] + o.x
    const y = base[1] + o.y
    const R = (NODE_R[node.kind] * box.size) / 100 * r
    if (node.kind === 'dot') {
      ctx.fillStyle = BLUE
      ctx.beginPath()
      ctx.arc(x, y, R, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = 'rgba(67, 97, 238, 0.3)'
      ctx.lineWidth = lw * 0.7
      ctx.beginPath()
      ctx.arc(x, y, R * 2.1, 0, Math.PI * 2)
      ctx.stroke()
      return
    }
    if (i === MAIN_NODE) {
      for (let layer = 0; layer < 2; layer += 1) {
        const p = pulseAt(f.pulseTime, layer)
        if (p.alpha <= 0.002) continue
        const pr = R * (1 + p.grow * 2.8)
        const gl = ctx.createRadialGradient(x, y, R * 0.6, x, y, pr)
        gl.addColorStop(0, `rgba(67, 97, 238, ${(p.alpha * 0.5).toFixed(3)})`)
        gl.addColorStop(1, 'rgba(67, 97, 238, 0)')
        ctx.fillStyle = gl
        ctx.beginPath()
        ctx.arc(x, y, pr, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = `rgba(67, 97, 238, ${p.alpha.toFixed(3)})`
        ctx.lineWidth = lw
        ctx.beginPath()
        ctx.arc(x, y, pr, 0, Math.PI * 2)
        ctx.stroke()
      }
    }
    // 링
    ctx.fillStyle = 'rgba(244, 247, 252, 0.96)'
    ctx.beginPath()
    ctx.arc(x, y, R, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = i === MAIN_NODE ? BLUE : 'rgba(67, 97, 238, 0.7)'
    ctx.lineWidth = lw * (i === MAIN_NODE ? 1.1 : 0.9)
    ctx.beginPath()
    ctx.arc(x, y, R, 0, Math.PI * 2)
    ctx.stroke()
    // 코어: 기울어진 방향으로 링 안에서 살짝 치우친다
    const tilt = Math.hypot(o.x, o.y)
    const shift = tilt > 0.01 ? Math.min(R * 0.28, tilt * 0.45) / tilt : 0
    const cx = x + o.x * shift
    const cy = y + o.y * shift
    const core = R * 0.46
    const cg = ctx.createRadialGradient(cx - core * 0.3, cy - core * 0.3, 0, cx, cy, core)
    cg.addColorStop(0, '#8ea3ff')
    cg.addColorStop(1, BLUE)
    ctx.fillStyle = cg
    ctx.beginPath()
    ctx.arc(cx, cy, core, 0, Math.PI * 2)
    ctx.fill()
  })

  // 모여드는 점: 자석에 이끌리듯 중심을 지나 휘어 들어가 선 위에서 흡수된다.
  for (const m of s.dots) {
    const arrive = lineTime(m.path, m.u)
    const gone = absorbed(f.a, arrive)
    if (gone >= 1) continue
    const e = moveProgress(f.a, m)
    const startPx: Pt = [m.start[0] * w, m.start[1] * h]
    const target = toCanvas(box, pointOn(m))
    const o = floatOffset(m.seed, f.time, 8)
    const p = magnetPosition([startPx[0] + o[0] * (1 - e) * fl, startPx[1] + o[1] * (1 - e) * fl], target, center, e)
    const k = 1 - gone
    ctx.fillStyle = `rgba(67, 97, 238, ${((0.35 + 0.35 * m.seed) * k).toFixed(3)})`
    ctx.beginPath()
    ctx.arc(p[0], p[1], (1.1 + 1.2 * m.seed) * (0.4 + 0.6 * k), 0, Math.PI * 2)
    ctx.fill()
  }

  // 태그: 라벨 태그는 노드 옆에 정착하고, 여분 태그는 가지 위에서 작아지며 사라진다.
  const px = s.narrow ? 11 : 13
  const drawTag = (text: string, m: Mover, labelNode: number | null) => {
    const st = tagState(f.a, m, labelNode)
    if (st.alpha <= 0.01) return
    const size = px * st.scale
    ctx.font = `700 ${size.toFixed(1)}px ${s.family}`
    ctx.textBaseline = 'middle'
    const tw = ctx.measureText(text).width
    const startPx: Pt = [m.start[0] * w, m.start[1] * h]
    let target: Pt
    if (labelNode !== null) {
      const n = NODES[labelNode]!
      const o = off[labelNode]!
      const base = toCanvas(box, n.pos)
      const gap = (NODE_R[n.kind] * box.size) / 100 + 9
      // 오른쪽 끝에서 잘리지 않게 가장자리 안으로 밀어 넣는다
      target = [Math.min(base[0] + o.x + gap, w - tw - 6), base[1] + o.y]
    } else {
      target = toCanvas(box, pointOn(m))
    }
    const o = floatOffset(m.seed, f.time, 6)
    const p = magnetPosition([startPx[0] + o[0] * (1 - st.e) * fl, startPx[1] + o[1] * (1 - st.e) * fl], target, center, st.e)
    // 떠다닐 때는 옅은 회청색 + 얇은 테두리, 정착하면 로고 블루 글자만
    const settle = st.e
    const r = Math.round(lerp(91, 67, settle))
    const g = Math.round(lerp(106, 97, settle))
    const b = Math.round(lerp(132, 238, settle))
    const left = labelNode !== null ? p[0] : p[0] - tw / 2
    if (settle < 0.98) {
      ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${(0.28 * (1 - settle) * (st.alpha / 0.9)).toFixed(3)})`
      ctx.lineWidth = 1
      roundRectPath(ctx, left - 7, p[1] - size * 0.9, tw + 14, size * 1.8, size)
      ctx.stroke()
    }
    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${st.alpha.toFixed(3)})`
    ctx.textAlign = 'left'
    ctx.fillText(text, left, p[1])
  }
  s.labels.forEach((m, i) => {
    if (m) drawTag(NODES[i]!.label!, m, i)
  })
  s.extra.forEach((m, i) => drawTag(EXTRA_TAGS[i % EXTRA_TAGS.length]!, m, null))
}

function pointOn(m: Pick<Mover, 'path' | 'u'>): Pt {
  return pathPoint(PATHS[m.path]!, m.u)
}

/** 메인 노드가 나타나는 a 값: 파동 시작 시각을 구하는 데 쓴다 */
export const MAIN_NODE_TIME = nodeTime(MAIN_NODE)
