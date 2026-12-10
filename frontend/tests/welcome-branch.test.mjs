import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ASSEMBLE_START,
  ASSEMBLE_TIME,
  ENTRANCE_GAP,
  LINE_WINDOWS,
  MAIN_NODE,
  NODES,
  PATHS,
  PATH_COUNT,
  PULSE_PERIOD,
  absorbed,
  assembleOf,
  dprCap,
  entranceDelay,
  floatOffset,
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
  springStep,
  tagState,
  tiltTarget,
  toCanvas,
} from '../src/features/welcome/hero/branch.ts'

test('진입 모션: 카피 첫 줄, 둘째 줄, 서브 카피, CTA 가 0.15초 간격으로 이어진다', () => {
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(entranceDelay(i + 1) - entranceDelay(i) - ENTRANCE_GAP) < 1e-9)
  assert.equal(ENTRANCE_GAP, 0.15)
  assert.ok(entranceDelay(0) < entranceDelay(3))
})

test('재조립은 로드 0.5초 뒤에 시작해 단조 증가하고 끝나면 1이다', () => {
  assert.equal(ASSEMBLE_START, 0.5)
  assert.equal(assembleOf(0), 0)
  assert.equal(assembleOf(ASSEMBLE_START), 0)
  assert.equal(assembleOf(ASSEMBLE_START + ASSEMBLE_TIME), 1)
  assert.equal(assembleOf(99), 1)
  let prev = -1
  for (let t = 0; t < 5; t += 0.1) {
    const v = assembleOf(t)
    assert.ok(v >= prev)
    prev = v
  }
})

test('형상: 줄기·가지 경로가 있고 모든 점이 0~100 안에 있으며 시작·끝 노드와 이어진다', () => {
  assert.equal(PATHS.length, PATH_COUNT)
  for (const path of PATHS) {
    for (const [x, y] of path.pts) assert.ok(x >= 0 && x <= 100 && y >= 0 && y <= 100)
    assert.equal(path.cum[0], 0)
    assert.ok(Math.abs(path.cum[path.cum.length - 1] - 1) < 1e-9)
    const start = NODES[path.startNode].pos
    const end = NODES[path.endNode].pos
    assert.ok(Math.hypot(path.pts[0][0] - start[0], path.pts[0][1] - start[1]) < 1e-6)
    const last = path.pts[path.pts.length - 1]
    assert.ok(Math.hypot(last[0] - end[0], last[1] - end[1]) < 1e-6)
  }
  assert.equal(NODES[MAIN_NODE].kind, 'main')
})

test('경로 위 지점은 u=0 이 시작, u=1 이 끝이고 길이 방향으로 단조롭게 이어진다', () => {
  for (const path of PATHS) {
    assert.deepEqual(pathPoint(path, 0), path.pts[0])
    const end = pathPoint(path, 1)
    assert.ok(Math.hypot(end[0] - path.pts[path.pts.length - 1][0], end[1] - path.pts[path.pts.length - 1][1]) < 1e-9)
    let prevCum = -1
    for (const c of path.cum) {
      assert.ok(c >= prevCum)
      prevCum = c
    }
  }
})

test('선 그리기: 줄기가 먼저, 가지가 차례로 그려지고 a=1 이면 전부 완성된다', () => {
  assert.ok(LINE_WINDOWS[0][0] < LINE_WINDOWS[1][0])
  for (let j = 0; j < PATH_COUNT; j++) {
    assert.equal(lineHead(0, j), 0)
    assert.equal(lineHead(1, j), 1)
    assert.ok(lineHead(0.5, j) <= 1)
  }
  assert.ok(lineHead(0.5, 0) > lineHead(0.5, 3))
  assert.ok(Math.abs(lineTime(1, 0) - LINE_WINDOWS[1][0]) < 1e-9)
  assert.ok(Math.abs(lineTime(1, 1) - LINE_WINDOWS[1][1]) < 1e-9)
})

test('노드는 선이 닿는 순간 나타나고 a=1 이면 모두 나타나 있다', () => {
  for (let i = 0; i < NODES.length; i++) {
    assert.equal(nodeReveal(0, i), 0)
    assert.equal(nodeReveal(1, i), 1)
    assert.ok(nodeTime(i) >= 0 && nodeTime(i) < 1)
  }
  // 메인 노드(줄기 끝)는 줄기가 다 그려진 때 나타난다
  assert.ok(Math.abs(nodeTime(MAIN_NODE) - LINE_WINDOWS[0][1]) < 1e-9)
})

test('점 이동: 시작 전에는 출발점, 선이 닿는 때는 도착점이고 단조 증가하며 그 뒤 흡수된다', () => {
  const m = { path: 0, u: 0.5, seed: 0.4 }
  assert.equal(moveProgress(0, m), 0)
  const arrive = lineTime(0, 0.5)
  assert.equal(moveProgress(arrive, m), 1)
  let prev = -1
  for (let a = 0; a <= arrive; a += 0.01) {
    const v = moveProgress(a, m)
    assert.ok(v >= prev - 1e-12)
    prev = v
  }
  assert.equal(absorbed(arrive, arrive), 0)
  assert.equal(absorbed(arrive + 0.2, arrive), 1)
})

test('자석 이동: e=0 이면 출발점, e=1 이면 도착점이고 중간에는 중심 쪽으로 휜다', () => {
  const start = [0, 0]
  const target = [100, 0]
  const center = [50, 80]
  assert.deepEqual(magnetPosition(start, target, center, 0), start)
  assert.deepEqual(magnetPosition(start, target, center, 1), target)
  assert.ok(magnetPosition(start, target, center, 0.5)[1] > 5)
})

test('태그: 라벨 태그는 노드 라벨로 정착(작아지고 진해짐), 여분 태그는 가지 위에서 작아지며 사라진다', () => {
  const m = { start: [0.5, 0.5], path: 1, u: 0.5, seed: 0.3, absorb: false }
  const before = tagState(0, m, 1)
  const after = tagState(1, m, 1)
  assert.equal(before.e, 0)
  assert.equal(after.e, 1)
  assert.ok(after.scale < before.scale)
  assert.ok(after.alpha > before.alpha)
  const extra = { ...m, absorb: true }
  assert.ok(tagState(0, extra, null).alpha > 0.3)
  assert.equal(tagState(1, extra, null).alpha, 0)
  assert.ok(tagState(1, extra, null).scale <= 0.55)
})

test('점·태그 생성: 같은 시드면 같고, 수량과 범위가 맞다', () => {
  const a = makeMovers(100, 4, 11)
  const b = makeMovers(100, 4, 11)
  assert.deepEqual(a, b)
  assert.equal(a.dots.length + a.ambient.length, 100)
  assert.equal(a.extra.length, 4)
  assert.ok(a.ambient.length > 10)
  for (const m of [...a.dots, ...a.ambient, ...a.extra]) {
    assert.ok(m.start[0] >= 0 && m.start[0] <= 1 && m.start[1] >= 0 && m.start[1] <= 1)
    assert.ok(m.path >= 0 && m.path < PATH_COUNT)
    assert.ok(m.u > 0 && m.u < 1)
  }
})

test('떠다님은 작은 범위의 순수 함수다', () => {
  assert.deepEqual(floatOffset(0.3, 2, 8), floatOffset(0.3, 2, 8))
  for (let t = 0; t < 20; t += 0.5) {
    const [x, y] = floatOffset(0.7, t, 8)
    assert.ok(Math.abs(x) <= 8 && Math.abs(y) <= 8)
  }
})

test('노드 기울기 목표: 커서 방향으로, 가까울수록 크고 멀면 0, 최대치를 넘지 않는다', () => {
  assert.deepEqual(tiltTarget([100, 100], null, 300, 8), [0, 0])
  const near = tiltTarget([100, 100], [160, 100], 300, 8)
  assert.ok(near[0] > 0 && Math.abs(near[1]) < 1e-9)
  const far = tiltTarget([100, 100], [390, 100], 300, 8)
  assert.ok(far[0] < near[0])
  assert.deepEqual(tiltTarget([100, 100], [500, 100], 300, 8), [0, 0])
  const up = tiltTarget([100, 100], [100, 40], 300, 8)
  assert.ok(up[1] < 0)
  for (const d of [1, 20, 100, 250]) assert.ok(Math.hypot(...tiltTarget([0, 0], [d, 0], 300, 8)) <= 8 + 1e-9)
})

test('스프링: 탄성 있게 살짝 넘쳤다가 가라앉고 발산하지 않는다', () => {
  let s = { x: 0, y: 0, vx: 0, vy: 0 }
  let peak = 0
  for (let i = 0; i < 240; i++) {
    s = springStep(s, [10, 0], 1 / 60)
    assert.ok(Number.isFinite(s.x))
    peak = Math.max(peak, s.x)
  }
  assert.ok(peak > 10 && peak < 12.5, `최대 ${peak}`)
  assert.ok(Math.abs(s.x - 10) < 0.01)
  // 큰 dt 도 안정적이다
  let t = { x: 0, y: 0, vx: 0, vy: 0 }
  for (let i = 0; i < 60; i++) t = springStep(t, [10, 0], 1)
  assert.ok(Number.isFinite(t.x) && Math.abs(t.x) < 30)
})

test('경로 오프셋은 시작 노드에서 끝 노드 이동량으로 부드럽게 이어진다', () => {
  assert.deepEqual(pathOffset([0, 0], [6, 4], 0), [0, 0])
  assert.deepEqual(pathOffset([0, 0], [6, 4], 1), [6, 4])
  assert.ok(pathOffset([0, 0], [6, 4], 0.5)[0] > 2.9 && pathOffset([0, 0], [6, 4], 0.5)[0] < 3.1)
})

test('펄스: 주기마다 반복되고 퍼질수록 옅어지며 두 겹이 반 주기 어긋난다', () => {
  assert.equal(pulseAt(-1, 0).alpha, 0)
  const p0 = pulseAt(0, 0)
  const p1 = pulseAt(PULSE_PERIOD * 0.6, 0)
  assert.ok(p0.alpha > p1.alpha)
  assert.ok(p1.grow > p0.grow)
  assert.ok(Math.abs(pulseAt(PULSE_PERIOD, 0).grow - p0.grow) < 1e-9)
  assert.ok(Math.abs(pulseAt(0, 1).grow - 0.5) < 1e-9)
  for (let t = 0; t < 10; t += 0.1) assert.ok(pulseAt(t, 0).alpha <= 0.38 + 1e-9)
})

test('빛 스침: 형상 밖 왼쪽에서 시작해 오른쪽으로 지나가고 처음과 끝에서는 보이지 않는다', () => {
  assert.equal(shineBand(0).alpha, 0)
  assert.ok(Math.abs(shineBand(1).alpha) < 1e-9)
  assert.ok(shineBand(0).center < 0 && shineBand(1).center > 1)
  assert.ok(shineBand(0.5).alpha > 0.99)
  assert.ok(shineBand(0.3).center < shineBand(0.7).center)
})

test('배치: 형상 정사각형은 캔버스 안에 들어가고, 좌표 변환은 선형이다', () => {
  for (const [w, h] of [
    [900, 780],
    [360, 380],
  ]) {
    const box = sceneBox(w, h)
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.size <= w && box.y + box.size <= h)
  }
  const box = sceneBox(900, 780)
  assert.deepEqual(toCanvas(box, [0, 0]), [box.x, box.y])
  assert.ok(Math.abs(toCanvas(box, [100, 100])[0] - (box.x + box.size)) < 1e-9)
})

test('DPR 상한: 데스크톱 2, 모바일 1.5', () => {
  assert.equal(dprCap(1200, 3), 2)
  assert.equal(dprCap(360, 3), 1.5)
  assert.equal(dprCap(360, 1), 1)
  assert.equal(dprCap(360, 0), 1)
})
