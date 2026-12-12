// S-10 4분면 점 이름의 자리. 점수가 비슷한 직무끼리 이름이 겹치거나 이름이 그림 밖으로 나가지 않게,
// 점 오른쪽·왼쪽과 위아래로 조금씩 옮긴 자리 중에서 가장 덜 움직이는 조합을 고른다. 점의 위치(점수)는 옮기지 않는다.

export interface LabelPoint {
  name: string
  /** 0~100. 가로(해 본 정도) */
  x: number
  /** 0~100. 세로(다시 하고 싶은 정도), 위가 100 */
  y: number
}

export interface LabelPlace {
  side: 'left' | 'right'
  /** 점 가운데에서 이름 가운데까지 세로로 옮긴 px(아래가 +) */
  dy: number
}

interface Box {
  left: number
  right: number
  top: number
  bottom: number
}

// 화면 값(QuadrantChart.vue)과 같은 치수(px): 점 14, 점 가운데에서 이름까지 12, 이름 줄 높이 16, 점 자리 바깥 좌우 여백 20.
const DOT_RADIUS = 7
const LABEL_GAP = 12
const LABEL_HEIGHT = 16
const SIDE_ROOM = 18
const STEP = 4
const MAX_SHIFT = 96
const SIDE_COST = 6
// 직무는 4개라 금방 끝난다. 직무가 늘어도 화면이 멈추지 않게 시도 횟수를 막아 둔다.
const MAX_TRIES = 20000

/** 12px 굵은 글자의 폭을 넉넉하게 어림한다(한글 12, 빈칸 4, 그 밖 10). */
export function labelWidth(name: string): number {
  let width = 0
  for (const ch of name) width += ch === ' ' ? 4 : /[가-힣]/.test(ch) ? 12 : 10
  return width
}

const hits = (a: Box, b: Box) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top

/** 오른쪽 끝에 가까운 점은 이름을 왼쪽에 먼저 놓아 본다. */
const defaultPlace = (point: LabelPoint): LabelPlace => ({
  side: point.x > 85 ? 'left' : 'right',
  dy: 0,
})

/** 점 자리의 크기(px)와 점들을 받아 이름마다 자리를 정한다. 크기를 아직 모르면 기본 자리를 준다. */
export function placeLabels(points: LabelPoint[], width: number, height: number): LabelPlace[] {
  if (width <= 0 || height <= 0) return points.map(defaultPlace)

  const dots = points.map((p) => {
    const cx = (p.x / 100) * width
    const cy = (1 - p.y / 100) * height
    const box = {
      left: cx - DOT_RADIUS,
      right: cx + DOT_RADIUS,
      top: cy - DOT_RADIUS,
      bottom: cy + DOT_RADIUS,
    }
    return { cx, cy, box }
  })

  const candidates = points.map((point, i) => {
    const { cx, cy } = dots[i]
    const first = defaultPlace(point).side
    const textWidth = labelWidth(point.name)
    const list: { place: LabelPlace; box: Box; cost: number }[] = []
    for (const side of ['right', 'left'] as const) {
      const left = side === 'right' ? cx + LABEL_GAP : cx - LABEL_GAP - textWidth
      const right = left + textWidth
      if (left < -SIDE_ROOM || right > width + SIDE_ROOM) continue
      for (let dy = -MAX_SHIFT; dy <= MAX_SHIFT; dy += STEP) {
        // 이름 가운데가 점 자리 안에 있어야 칸 제목과 겹치지 않는다.
        if (cy + dy < 0 || cy + dy > height) continue
        const top = cy + dy - LABEL_HEIGHT / 2
        const box = { left, right, top, bottom: top + LABEL_HEIGHT }
        if (dots.some((dot, j) => j !== i && hits(box, dot.box))) continue
        list.push({
          place: { side, dy },
          box,
          cost: Math.abs(dy) + (side === first ? 0 : SIDE_COST),
        })
      }
    }
    return list.sort((a, b) => a.cost - b.cost)
  })

  let best: LabelPlace[] | null = null
  let bestCost = Infinity
  let tries = 0
  const chosen: LabelPlace[] = []
  const boxes: Box[] = []
  const search = (i: number, cost: number) => {
    if (i === points.length) {
      best = [...chosen]
      bestCost = cost
      return
    }
    for (const candidate of candidates[i]) {
      if (cost + candidate.cost >= bestCost || ++tries > MAX_TRIES) return
      if (boxes.some((box) => hits(box, candidate.box))) continue
      chosen.push(candidate.place)
      boxes.push(candidate.box)
      search(i + 1, cost + candidate.cost)
      chosen.pop()
      boxes.pop()
    }
  }
  search(0, 0)
  return best ?? points.map(defaultPlace)
}
