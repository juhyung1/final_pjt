import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  CHALLENGE_PAGE_SIZE,
  challengePageOf,
  emptyMessageOf,
  filterByPeriod,
  PERIOD_CHIPS,
  PERIOD_TABS,
  periodCounts,
  periodFilterOf,
  sliceChallengePage,
} from '../src/features/challenge/challengePeriod.ts'
import { LAB_TABS, labTabOf } from '../src/features/challenge/labTabs.ts'

const items = [
  { id: 1, period: 'ONGOING' },
  { id: 2, period: 'UPCOMING' },
  { id: 3, period: 'ENDED' },
  { id: 4, period: 'ENDED' },
]
const ids = (filter) => filterByPeriod(items, filter).map((item) => item.id)

test('기간 필터: 고른 기간만 남기고 순서는 서버가 준 그대로다', () => {
  assert.deepEqual(ids(''), [1, 2, 3, 4])
  assert.deepEqual(ids('ongoing'), [1])
  assert.deepEqual(ids('upcoming'), [2])
  assert.deepEqual(ids('ended'), [3, 4])
})

test('기간 필터: 주소의 모르는 값은 전체로 본다', () => {
  assert.equal(periodFilterOf('upcoming'), 'upcoming')
  for (const value of [undefined, null, '', 'UPCOMING', 'done', ['ended']]) {
    assert.equal(periodFilterOf(value), '', String(value))
  }
})

test('기간 필터: 칸마다 건수와 빈 안내가 있다', () => {
  assert.deepEqual(periodCounts(items), { '': 4, ongoing: 1, upcoming: 1, ended: 2 })
  assert.deepEqual(
    PERIOD_TABS.map((tab) => tab.label),
    ['전체', '진행 중', '예정', '마감'],
  )
  assert.equal(emptyMessageOf('upcoming'), '예정인 챌린지가 없어요.')
  assert.equal(emptyMessageOf('ended'), '마감된 챌린지가 없어요.')
  assert.deepEqual(
    [PERIOD_CHIPS.ONGOING.label, PERIOD_CHIPS.UPCOMING.label, PERIOD_CHIPS.ENDED.label],
    ['진행 중', '예정', '마감'],
  )
})

test('쪽 나누기: 12개씩 자르고 순서는 그대로다', () => {
  assert.equal(CHALLENGE_PAGE_SIZE, 12)
  const many = Array.from({ length: 25 }, (_, i) => i + 1)
  assert.deepEqual(sliceChallengePage(many, 0), {
    items: many.slice(0, 12),
    page: 0,
    totalPages: 3,
  })
  assert.deepEqual(sliceChallengePage(many, 2), { items: [25], page: 2, totalPages: 3 })
  assert.equal(sliceChallengePage(many.slice(0, 12), 0).totalPages, 1)
  assert.equal(sliceChallengePage(many.slice(0, 13), 0).totalPages, 2)
})

test('쪽 나누기: 없는 쪽이면 마지막 쪽, 이상한 주소 값이면 첫 쪽', () => {
  assert.deepEqual(sliceChallengePage([1, 2], 9), { items: [1, 2], page: 0, totalPages: 1 })
  assert.deepEqual(sliceChallengePage([], 0), { items: [], page: 0, totalPages: 1 })
  assert.equal(challengePageOf('3'), 3)
  for (const value of [undefined, null, '', '-1', '1.5', 'x', ['2']]) {
    assert.equal(challengePageOf(value), 0, String(value))
  }
})

test('실험실 탭: 라우트 이름으로 고르고, 두 라우트는 같은 화면을 쓴다', () => {
  assert.equal(labTabOf('ExperimentList')?.value, 'experiments')
  assert.equal(labTabOf('ChallengeList')?.value, 'challenges')
  assert.equal(labTabOf('ExperimentDetail'), null)
  assert.deepEqual(
    LAB_TABS.map((tab) => tab.label),
    ['내 실험', '챌린지'],
  )
  for (const file of ['index.ts', 'communityRoutes.ts']) {
    const router = readFileSync(new URL(`../src/router/${file}`, import.meta.url), 'utf8')
    assert.match(router, /import\('@\/views\/record\/LabView\.vue'\)/, file)
    assert.doesNotMatch(router, /(Experiment|Challenge)ListView/, file)
  }
})
