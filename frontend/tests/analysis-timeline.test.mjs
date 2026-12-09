import assert from 'node:assert/strict'
import test from 'node:test'
import {
  VISIBLE_POINTS,
  buildTimeline,
  lineSegments,
  readAllPages,
} from '../src/api/analysisTimeline.ts'

// 분석 한 건. scores 는 { 직무id: [해 본 정도, 다시 하고 싶은 정도] } 로 줄여 쓴다.
function analysis(id, periodEnd, createdAt, scores, status = 'CURRENT') {
  return {
    id,
    status,
    periodStart: '2026-11-01',
    periodEnd,
    createdAt,
    scores: Object.entries(scores).map(([roleId, [experience, preference]]) => ({
      jobRoleId: Number(roleId),
      experienceScore: experience,
      preferenceScore: preference,
      holdReason: experience === null || preference === null ? 'PREFERENCE_DAYS_LT_2' : null,
    })),
  }
}

const ids = (timeline) => timeline.points.map((p) => p.analysisId)

test('가로축은 만든 시각이 아니라 분석 기간의 끝이다(나중에 만든 지난 기간 분석이 앞에 온다)', () => {
  const timeline = buildTimeline({
    jobRoleId: 1,
    analyses: [
      analysis(3, '2026-11-20', '2026-12-01T09:00:00', { 1: [50, 60] }),
      analysis(1, '2026-11-10', '2026-11-10T09:00:00', { 1: [30, null] }),
      analysis(2, '2026-11-15', '2026-11-15T09:00:00', { 1: [40, null] }),
    ],
  })
  assert.deepEqual(ids(timeline), [1, 2, 3])
})

test('기간 끝이 같으면 만든 시각 전체로, 그래도 같으면 id 로 순서를 정한다', () => {
  const timeline = buildTimeline({
    jobRoleId: 1,
    analyses: [
      analysis(7, '2026-11-20', '2026-11-20T10:00:00.5', { 1: [1, 1] }),
      analysis(5, '2026-11-20', '2026-11-20T10:00:00', { 1: [1, 1] }),
      analysis(9, '2026-11-20', '2026-11-20T09:59:59', { 1: [1, 1] }),
      analysis(6, '2026-11-20', '2026-11-20T10:00:00', { 1: [1, 1] }),
    ],
  })
  assert.deepEqual(ids(timeline), [9, 5, 6, 7])
})

test('이 직무가 없는 분석은 뺀다', () => {
  const timeline = buildTimeline({
    jobRoleId: 2,
    analyses: [
      analysis(1, '2026-11-10', '2026-11-10T09:00:00', { 1: [30, null] }),
      analysis(2, '2026-11-17', '2026-11-17T09:00:00', { 1: [30, null], 2: [10, null] }),
    ],
  })
  assert.deepEqual(ids(timeline), [2])
})

test('STALE 은 선에 남기고 상태만 단다. INVALIDATED 는 선에서 빼고 표(points)에는 남긴다', () => {
  const timeline = buildTimeline({
    jobRoleId: 1,
    analyses: [
      analysis(1, '2026-11-01', '2026-11-01T09:00:00', { 1: [10, null] }, 'STALE'),
      analysis(2, '2026-11-08', '2026-11-08T09:00:00', { 1: [20, null] }, 'INVALIDATED'),
      analysis(3, '2026-11-15', '2026-11-15T09:00:00', { 1: [30, null] }),
    ],
  })
  assert.deepEqual(
    timeline.points.map((p) => [p.analysisId, p.status, p.line]),
    [
      [1, 'STALE', true],
      [2, 'INVALIDATED', false],
      [3, 'CURRENT', true],
    ],
  )
  assert.equal(timeline.plotted, 2)
  // 근거가 지워진 점 자리에서 선이 끊긴다(양옆을 이어 그리지 않는다).
  assert.deepEqual(lineSegments(timeline.points, 'experience'), [
    [{ index: 0, value: 10 }],
    [{ index: 2, value: 30 }],
  ])
})

test('점수가 null 인 점은 선을 끊고 표에는 남는다', () => {
  const timeline = buildTimeline({
    jobRoleId: 1,
    analyses: [
      analysis(1, '2026-11-01', '2026-11-01T09:00:00', { 1: [10, 20] }),
      analysis(2, '2026-11-08', '2026-11-08T09:00:00', { 1: [null, null] }),
      analysis(3, '2026-11-15', '2026-11-15T09:00:00', { 1: [30, 40] }),
      analysis(4, '2026-11-22', '2026-11-22T09:00:00', { 1: [35, 45] }),
    ],
  })
  assert.equal(timeline.points.length, 4)
  assert.equal(timeline.points[1].experience, null)
  assert.equal(timeline.points[1].holdReason, 'PREFERENCE_DAYS_LT_2')
  assert.equal(timeline.plotted, 3)
  assert.deepEqual(
    lineSegments(timeline.points, 'preference').map((s) => s.map((p) => p.index)),
    [[0], [2, 3]],
  )
})

test('두 축 점수가 모두 없으면 그래프에 찍히는 점이 0개다', () => {
  const timeline = buildTimeline({
    jobRoleId: 1,
    analyses: [analysis(1, '2026-11-01', '2026-11-01T09:00:00', { 1: [null, null] })],
  })
  assert.equal(timeline.points.length, 1)
  assert.equal(timeline.plotted, 0)
})

test('점이 1개면 plotted 가 1이고 한 점짜리 조각만 나온다', () => {
  const timeline = buildTimeline({
    jobRoleId: 1,
    analyses: [analysis(1, '2026-11-01', '2026-11-01T09:00:00', { 1: [10, null] })],
  })
  assert.equal(timeline.plotted, 1)
  assert.deepEqual(lineSegments(timeline.points, 'experience'), [[{ index: 0, value: 10 }]])
  assert.deepEqual(lineSegments(timeline.points, 'preference'), [])
})

test('분석이 없으면 빈 타임라인이다', () => {
  const timeline = buildTimeline({ jobRoleId: 1, analyses: [] })
  assert.deepEqual(timeline.points, [])
  assert.equal(timeline.plotted, 0)
  assert.equal(timeline.hiddenCount, 0)
})

test('같은 날 점이 여러 개여도 모두 남는다', () => {
  const timeline = buildTimeline({
    jobRoleId: 1,
    analyses: [
      analysis(1, '2026-11-20', '2026-11-20T09:00:00', { 1: [10, null] }),
      analysis(2, '2026-11-20', '2026-11-20T18:00:00', { 1: [20, null] }),
    ],
  })
  assert.deepEqual(ids(timeline), [1, 2])
})

test('최근 12개만 보이고 더 오래된 개수를 알려 준다', () => {
  const many = Array.from({ length: 15 }, (_, i) => {
    const day = String(i + 1).padStart(2, '0')
    return analysis(i + 1, `2026-11-${day}`, `2026-11-${day}T09:00:00`, { 1: [i, null] })
  })
  const timeline = buildTimeline({ jobRoleId: 1, analyses: many })
  assert.equal(VISIBLE_POINTS, 12)
  assert.equal(timeline.points.length, 12)
  assert.equal(timeline.hiddenCount, 3)
  assert.equal(timeline.points[0].analysisId, 4)
  assert.equal(timeline.points[11].analysisId, 15)
})

test('분석 기간이 서로 다르면 periodsDiffer 가 true, 모두 같으면 false 다', () => {
  const same = buildTimeline({
    jobRoleId: 1,
    analyses: [
      analysis(1, '2026-11-10', '2026-11-10T09:00:00', { 1: [1, 1] }),
      analysis(2, '2026-11-10', '2026-11-10T10:00:00', { 1: [1, 1] }),
    ],
  })
  assert.equal(same.periodsDiffer, false)
  const differ = buildTimeline({
    jobRoleId: 1,
    analyses: [
      analysis(1, '2026-11-10', '2026-11-10T09:00:00', { 1: [1, 1] }),
      analysis(2, '2026-11-17', '2026-11-17T09:00:00', { 1: [1, 1] }),
    ],
  })
  assert.equal(differ.periodsDiffer, true)
})

test('실험 표시: 시작은 beforeSnapshotId, 완료는 afterSnapshotId 에 달리고 지금 보는 실험을 알린다', () => {
  const timeline = buildTimeline({
    jobRoleId: 3,
    currentExperimentId: '30',
    analyses: [
      analysis(41, '2026-11-23', '2026-11-23T09:00:00', { 3: [37.5, null] }),
      analysis(42, '2026-11-30', '2026-11-30T09:00:00', { 3: [62, 70] }),
    ],
    experiments: [
      {
        id: 30,
        jobRoleId: 3,
        task: '차트',
        status: 'COMPLETED',
        beforeSnapshotId: 41,
        afterSnapshotId: 42,
      },
      {
        id: 31,
        jobRoleId: 3,
        task: '다른 실험',
        status: 'IN_PROGRESS',
        beforeSnapshotId: 42,
        afterSnapshotId: null,
      },
      {
        id: 32,
        jobRoleId: 1,
        task: '다른 직무',
        status: 'COMPLETED',
        beforeSnapshotId: 41,
        afterSnapshotId: 42,
      },
    ],
  })
  const summary = (point) => point.markers.map((m) => `${m.experimentId}:${m.kind}:${m.current}`)
  assert.deepEqual(summary(timeline.points[0]), ['30:START:true'])
  assert.deepEqual(summary(timeline.points[1]), ['30:COMPLETE:true', '31:START:false'])
})

test('실험의 분석 id 가 이력(또는 보이는 12개) 밖이면 그 표시만 빠진다', () => {
  const timeline = buildTimeline({
    jobRoleId: 1,
    analyses: [analysis(2, '2026-11-10', '2026-11-10T09:00:00', { 1: [1, null] })],
    experiments: [
      { id: 1, jobRoleId: 1, task: 'a', beforeSnapshotId: 1, afterSnapshotId: 2 },
      { id: 2, jobRoleId: 1, task: 'b', beforeSnapshotId: null, afterSnapshotId: null },
    ],
  })
  assert.deepEqual(
    timeline.points[0].markers.map((m) => `${m.experimentId}:${m.kind}`),
    ['1:COMPLETE'],
  )
})

test('readAllPages: 총 개수만큼 읽으면 멈추고 truncated 가 아니다', async () => {
  const calls = []
  const pages = [
    { content: [1, 2], totalElements: 3 },
    { content: [3], totalElements: 3 },
  ]
  const result = await readAllPages(
    async (page) => {
      calls.push(page)
      return pages[page]
    },
    { maxPages: 4 },
  )
  assert.deepEqual(result, { items: [1, 2, 3], truncated: false })
  assert.deepEqual(calls, [0, 1])
})

test('readAllPages: 상한까지 읽고도 더 있으면 truncated 다', async () => {
  const calls = []
  const result = await readAllPages(
    async (page) => {
      calls.push(page)
      return { content: [page * 2, page * 2 + 1], totalElements: 100 }
    },
    { maxPages: 3 },
  )
  assert.deepEqual(result.items, [0, 1, 2, 3, 4, 5])
  assert.equal(result.truncated, true)
  assert.deepEqual(calls, [0, 1, 2])
})

test('readAllPages: 딱 상한 쪽수에서 다 읽었으면 truncated 가 아니다', async () => {
  const result = await readAllPages(async (page) => ({ content: [page], totalElements: 2 }), {
    maxPages: 2,
  })
  assert.deepEqual(result, { items: [0, 1], truncated: false })
})

test('readAllPages: 읽다가 실패하면 그대로 던진다', async () => {
  await assert.rejects(
    readAllPages(async (page) => {
      if (page === 1) throw new Error('network')
      return { content: [1], totalElements: 5 }
    }),
    /network/,
  )
})
