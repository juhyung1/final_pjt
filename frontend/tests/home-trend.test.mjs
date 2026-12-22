import assert from 'node:assert/strict'
import test from 'node:test'
import { buildBackupCsv } from '../src/features/account/recordBackup.ts'
import {
  buildHomeTrend,
  readTrendHistory,
  trendPaths,
  trendTicks,
  trendX,
} from '../src/features/home/homeTrend.ts'

const item = (id, date, scores) => ({
  id,
  status: 'CURRENT',
  periodStart: date,
  periodEnd: date,
  createdAt: `${date}T09:00:00`,
  scores: scores.map((experienceScore, i) => ({
    jobRoleId: i + 1,
    jobRoleName: `직무${i + 1}`,
    experienceScore,
  })),
})

test('홈 직무 그래프: 기간 안의 분석만, 같은 날은 마지막 것 하나로, 직무는 id 순으로 모두 그린다', () => {
  const trend = buildHomeTrend(
    [
      item(4, '2026-12-22', [70.4, 40, null, 20]),
      item(3, '2026-12-22', [10, 10, 10, 10]),
      item(2, '2026-12-10', [58, 45, null, 20]),
      item(1, '2026-10-01', [5, 5, 5, 5]),
    ],
    '2026-12-22',
    30,
  )
  assert.deepEqual(trend.dates, ['2026-12-10', '2026-12-22'])
  assert.deepEqual(
    trend.series.map((s) => [s.name, s.latest, s.delta]),
    [
      ['직무1', 70, 12],
      ['직무2', 40, -5],
      ['직무3', null, null],
      ['직무4', 20, 0],
    ],
  )
})

test('홈 직무 그래프: 근거가 지워진 분석은 선·최근 점수·증감에서 빼고, 오래된 분석은 남긴다', () => {
  const invalidated = (...args) => ({ ...item(...args), status: 'INVALIDATED' })
  const trend = buildHomeTrend(
    [
      invalidated(5, '2026-12-22', [90]),
      item(4, '2026-12-20', [20]),
      invalidated(3, '2026-12-20', [70]),
      { ...item(2, '2026-12-10', [15]), status: 'STALE' },
      invalidated(1, '2026-12-01', [80]),
    ],
    '2026-12-22',
    30,
  )
  assert.deepEqual(trend.dates, ['2026-12-10', '2026-12-20'])
  assert.equal(trend.series[0].latest, 20)
  assert.equal(trend.series[0].delta, 5)
  assert.deepEqual(buildHomeTrend([invalidated(1, '2026-12-22', [80])], '2026-12-22', 30), {
    dates: [],
    series: [],
  })
})

test('홈 직무 그래프: 기간 안에 분석이 없으면 점은 없고 최근 점수는 남는다', () => {
  const trend = buildHomeTrend([item(1, '2026-10-01', [30])], '2026-12-22', 7)
  assert.deepEqual(trend.dates, [])
  assert.equal(trend.series[0].latest, 30)
  assert.equal(trend.series[0].delta, null)
})

test('홈 직무 그래프: 실제 날짜 간격대로 놓고 점수가 없는 날에서 선을 끊는다', () => {
  const dates = ['2026-12-01', '2026-12-02', '2026-12-11']
  assert.deepEqual(
    [0, 1, 2].map((i) => trendX(dates, i)),
    [0, 10, 100],
  )
  assert.equal(trendX(['2026-12-01'], 0), 50)
  const point = (date, score) => ({ date, score })
  assert.deepEqual(trendPaths([point(dates[0], 20), point(dates[1], 30), point(dates[2], 40)]), [
    {
      line: 'M0,80 C5,80 5,70 10,70 C55,70 55,60 100,60',
      area: 'M0,80 C5,80 5,70 10,70 C55,70 55,60 100,60 L100,100 L0,100Z',
    },
  ])
  assert.deepEqual(
    trendPaths([point(dates[0], 20), point(dates[1], null), point(dates[2], 40)]),
    [],
  )
  assert.deepEqual(
    trendTicks(dates).map((t) => t.date),
    [dates[0], dates[2]],
  )
})

test('홈 직무 그래프: 하루에 여러 번 분석해도 기간을 덮을 때까지 다음 쪽을 읽는다', async () => {
  const pages = [
    [item(6, '2026-12-22', [60]), item(5, '2026-12-22', [50])],
    [item(4, '2026-12-22', [40]), item(3, '2026-12-01', [30])],
    [item(2, '2026-11-01', [20]), item(1, '2026-10-01', [10])],
    [item(0, '2026-09-01', [5])],
  ]
  const asked = []
  const read = (from, totalElements) =>
    readTrendHistory(async (page) => {
      asked.push(page)
      return { content: from[page] ?? [], totalElements }
    }, '2026-12-22')

  const history = await read(pages, 7)
  assert.deepEqual(asked, [0, 1, 2]) // 30일보다 오래된 분석이 나온 쪽에서 멈춘다
  assert.deepEqual(buildHomeTrend(history, '2026-12-22', 30).dates, ['2026-12-01', '2026-12-22'])

  asked.length = 0
  assert.equal((await read(pages.slice(0, 2), 4)).length, 4)
  assert.deepEqual(asked, [0, 1]) // 다 읽었으면 멈춘다
  asked.length = 0
  assert.deepEqual(await read([], 0), [])
  assert.deepEqual(asked, [0])
})

test('백업 파일: 경험과 실험을 한 파일에 담고, 쉼표·따옴표와 수식으로 시작하는 글을 안전하게 적는다', () => {
  const csv = buildBackupCsv(
    [
      {
        type: 'PROJECT',
        doneDate: '2026-12-01',
        endDate: null,
        title: '=HYPERLINK("x")',
        task: 'API, "설계"',
        competencies: [{ name: 'SQL' }, { name: 'API' }],
        outputLink: null,
      },
    ],
    [
      {
        status: 'DONE',
        task: '실험',
        jobRoleName: '백엔드',
        expectedOutput: '',
        criterion: '',
        retrospective: null,
      },
    ],
    { type: () => '프로젝트', status: () => '완료' },
  )
  const [header, experience, experiment] = csv.split('\r\n')
  assert.match(header, /^"구분","날짜"/)
  assert.ok(experience.includes(`"'=HYPERLINK(""x"")"`))
  assert.ok(experience.includes('"API, ""설계"""'))
  assert.ok(experience.includes('"SQL, API"'))
  assert.match(experiment, /^"실험","","완료","실험"/)
  assert.equal(header.split(',').length, experiment.split(',').length)
})
