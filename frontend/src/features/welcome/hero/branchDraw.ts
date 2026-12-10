// 히어로 브랜치 그리기(Canvas 2D). 계산은 branch.ts 의 순수 함수가 하고, 여기서는 받은 값으로 그리기만 한다.
// 얇은 선(1.5~2px, 라운드 캡, 끝으로 갈수록 블루 그라데이션) + 노드(얇은 링 + 코어) + 떠다니는 점·태그. 새 패키지 없이 Canvas 2D 만 쓴다.

import {
  ASSEMBLY_PATHS,
  EXTRA_TAGS,
  MAIN_NODE,
  MERGE_FLASHES,
  NODES,
  NODE_R,
  PATHS,
  SCROLL_LABELS,
  DOT_COUNT_NARROW,
  DOT_COUNT_WIDE,
  absorbed,
  branchStrength,
  clamp,
  commitDots,
  connectorHead,
  labelAlpha,
  masterGlow,
  mergeFlash,
  selectBurst,
  selectOf,
  tagFade,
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
    node.label
      ? ({
          start: starts[i % starts.length]!,
          path: 0,
          u: 0.5,
          seed: 0.17 + i * 0.21,
          absorb: false,
        } as Mover)
      : undefined,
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

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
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
  /** 스크롤 진행도 0~1(커밋 흐름·머지·직무 선택). 동작 줄이기에서는 1 */
  p: number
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
  // 0~2번은 재조립 때 그려지고, 3·4번은 스크롤로 그려지는 머지 연결선이다. master(0번)는 합쳐질수록 굵고 밝아지고 나머지는 옅어진다.
  const strength = branchStrength(f.p)
  const glow = masterGlow(f.p)
  PATHS.forEach((path, j) => {
    const head = j < ASSEMBLY_PATHS ? lineHead(f.a, j) : connectorHead(f.p, j)
    if (head <= 0) return
    const master = j === 0
    const mg = master ? glow : 0
    ctx.globalAlpha = master ? 1 : strength
    const so = off[path.startNode]!
    const eo = off[path.endNode]!
    const first = toCanvas(box, path.pts[0]!)
    const last = toCanvas(box, path.pts[path.pts.length - 1]!)
    const grad = ctx.createLinearGradient(first[0], first[1], last[0], last[1])
    grad.addColorStop(0, `rgba(140, 160, 255, ${(0.55 + 0.3 * mg).toFixed(3)})`)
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
    ctx.strokeStyle = `rgba(67, 97, 238, ${(0.08 + 0.12 * mg).toFixed(3)})`
    ctx.lineWidth = lw * (3.4 + 4 * mg)
    ctx.stroke()
    trace()
    ctx.strokeStyle = grad
    ctx.lineWidth = lw * (1 + 1.1 * mg)
    ctx.stroke()
    if (mg > 0.01) {
      // 밝아짐: 굵어진 선 가운데에 옅은 하이라이트
      trace()
      ctx.strokeStyle = `rgba(214, 224, 255, ${(0.7 * mg).toFixed(3)})`
      ctx.lineWidth = lw * 0.6
      ctx.stroke()
    }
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
    ctx.globalAlpha = 1
  })

  // 노드: 얇은 링 + 코어. 커서 쪽으로 기울면 코어가 링 안에서 더 치우친다. 메인 노드는 파동이 퍼진다.
  NODES.forEach((node, i) => {
    const r = nodeReveal(f.a, i)
    if (r <= 0.001) return
    const o = off[i]!
    const base = toCanvas(box, node.pos)
    const x = base[0] + o.x
    const y = base[1] + o.y
    const isMain = i === MAIN_NODE
    // 직무 선택: 끝 노드가 커지고 코어가 로고 블루로 채워진다
    const sel = isMain ? selectOf(f.p) : 0
    const R = ((NODE_R[node.kind] * box.size) / 100) * r * (1 + 0.55 * sel)
    ctx.globalAlpha = isMain || i === 3 ? 1 : Math.max(strength, 0.75)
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
    if (isMain) {
      const boost = 1 + 0.8 * sel
      for (let layer = 0; layer < 2; layer += 1) {
        const p = pulseAt(f.pulseTime, layer)
        if (p.alpha <= 0.002) continue
        const pr = R * (1 + p.grow * 2.8)
        const al = Math.min(1, p.alpha * boost)
        const gl = ctx.createRadialGradient(x, y, R * 0.6, x, y, pr)
        gl.addColorStop(0, `rgba(67, 97, 238, ${(al * 0.5).toFixed(3)})`)
        gl.addColorStop(1, 'rgba(67, 97, 238, 0)')
        ctx.fillStyle = gl
        ctx.beginPath()
        ctx.arc(x, y, pr, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = `rgba(67, 97, 238, ${al.toFixed(3)})`
        ctx.lineWidth = lw
        ctx.beginPath()
        ctx.arc(x, y, pr, 0, Math.PI * 2)
        ctx.stroke()
      }
      // 선택 순간 한 번 퍼지는 큰 링
      const burst = selectBurst(f.p)
      if (burst.alpha > 0.002) {
        ctx.strokeStyle = `rgba(67, 97, 238, ${burst.alpha.toFixed(3)})`
        ctx.lineWidth = lw * 1.2
        ctx.beginPath()
        ctx.arc(x, y, R * (1 + burst.grow * 3.6), 0, Math.PI * 2)
        ctx.stroke()
      }
    }
    // 머지 순간: 노드 링이 한 번 짧게 퍼지며 옅어진다
    if (MERGE_FLASHES.some((m) => m.node === i)) {
      const fl2 = mergeFlash(f.p, i)
      if (fl2.alpha > 0.002) {
        ctx.strokeStyle = `rgba(67, 97, 238, ${fl2.alpha.toFixed(3)})`
        ctx.lineWidth = lw
        ctx.beginPath()
        ctx.arc(x, y, R * (1.15 + fl2.grow * 1.9), 0, Math.PI * 2)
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
    const core = R * (0.46 + 0.3 * sel)
    const cg = ctx.createRadialGradient(cx - core * 0.3, cy - core * 0.3, 0, cx, cy, core)
    cg.addColorStop(
      0,
      `rgb(${Math.round(lerp(142, 67, sel))}, ${Math.round(lerp(163, 97, sel))}, ${Math.round(lerp(255, 238, sel))})`,
    )
    cg.addColorStop(1, BLUE)
    ctx.fillStyle = cg
    ctx.beginPath()
    ctx.arc(cx, cy, core, 0, Math.PI * 2)
    ctx.fill()
  })
  ctx.globalAlpha = 1

  // 커밋 점(경험): 가지 선을 따라 흐르는 작은 연한 블루 점 + 얇은 링. 선이 아직 그려지지 않은 곳에는 나타나지 않는다.
  const cr = clamp(box.size / 230, 1.6, 2.4)
  for (const d of commitDots(f.p, s.narrow)) {
    if (d.alpha <= 0.01) continue
    const path = PATHS[d.path]!
    const head = d.path < ASSEMBLY_PATHS ? lineHead(f.a, d.path) : connectorHead(f.p, d.path)
    if (d.u > head) continue
    const so = off[path.startNode]!
    const eo = off[path.endNode]!
    const base = toCanvas(box, pathPoint(path, d.u))
    const o = pathOffset([so.x, so.y], [eo.x, eo.y], d.u)
    const x = base[0] + o[0]
    const y = base[1] + o[1]
    ctx.fillStyle = `rgba(67, 97, 238, ${(0.1 * d.alpha).toFixed(3)})`
    ctx.beginPath()
    ctx.arc(x, y, cr * 3.2, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = `rgba(67, 97, 238, ${(0.45 * d.alpha).toFixed(3)})`
    ctx.lineWidth = lw * 0.6
    ctx.beginPath()
    ctx.arc(x, y, cr * 2.1, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = `rgba(128, 149, 255, ${d.alpha.toFixed(3)})`
    ctx.beginPath()
    ctx.arc(x, y, cr, 0, Math.PI * 2)
    ctx.fill()
  }

  // 모여드는 점: 자석에 이끌리듯 중심을 지나 휘어 들어가 선 위에서 흡수된다.
  for (const m of s.dots) {
    const arrive = lineTime(m.path, m.u)
    const gone = absorbed(f.a, arrive)
    if (gone >= 1) continue
    const e = moveProgress(f.a, m)
    const startPx: Pt = [m.start[0] * w, m.start[1] * h]
    const target = toCanvas(box, pointOn(m))
    const o = floatOffset(m.seed, f.time, 8)
    const p = magnetPosition(
      [startPx[0] + o[0] * (1 - e) * fl, startPx[1] + o[1] * (1 - e) * fl],
      target,
      center,
      e,
    )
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
    st.alpha *= tagFade(f.p)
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
    const p = magnetPosition(
      [startPx[0] + o[0] * (1 - st.e) * fl, startPx[1] + o[1] * (1 - st.e) * fl],
      target,
      center,
      st.e,
    )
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

  // 스크롤 라벨: 가지 이름은 선 위에 아주 작고 옅게, 마지막 "직무 선택"만 파란 칩으로 확정한다.
  const lpx = s.narrow ? 10 : 11.5
  for (const l of SCROLL_LABELS) {
    const al = labelAlpha(f.p, l)
    if (al <= 0.01) continue
    if (l.kind === 'chip') {
      const o = off[l.node]!
      const nb = toCanvas(box, NODES[l.node]!.pos)
      const nr = ((NODE_R[NODES[l.node]!.kind] * box.size) / 100) * (1 + 0.55 * selectOf(f.p))
      ctx.font = `700 ${(lpx + 1).toFixed(1)}px ${s.family}`
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'center'
      const cw = ctx.measureText(l.text).width + 20
      const ch = lpx + 12
      const cx = clamp(nb[0] + o.x, cw / 2 + 6, w - cw / 2 - 6)
      const cy = nb[1] + o.y - nr - ch / 2 - 8 + (1 - al) * 5
      ctx.globalAlpha = al
      ctx.fillStyle = BLUE
      roundRectPath(ctx, cx - cw / 2, cy - ch / 2, cw, ch, ch / 2)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.fillText(l.text, cx, cy + 0.5)
      ctx.globalAlpha = 1
      continue
    }
    ctx.font = `700 ${lpx.toFixed(1)}px ${s.family}`
    ctx.textBaseline = 'middle'
    ctx.fillStyle = `rgba(67, 97, 238, ${(0.62 * al).toFixed(3)})`
    if (l.node >= 0) {
      // 노드 왼쪽 위, 선 위에 오른쪽 정렬
      const o = off[l.node]!
      const nb = toCanvas(box, NODES[l.node]!.pos)
      ctx.textAlign = 'right'
      const nr = (NODE_R[NODES[l.node]!.kind] * box.size) / 100
      ctx.fillText(l.text, nb[0] + o.x - nr - 4, nb[1] + o.y - 12)
    } else if (l.at) {
      const pos = toCanvas(box, l.at)
      ctx.textAlign = 'center'
      ctx.fillText(l.text, pos[0], pos[1] - 6)
    }
  }
}

function pointOn(m: Pick<Mover, 'path' | 'u'>): Pt {
  return pathPoint(PATHS[m.path]!, m.u)
}

/** 메인 노드가 나타나는 a 값: 파동 시작 시각을 구하는 데 쓴다 */
export const MAIN_NODE_TIME = nodeTime(MAIN_NODE)
