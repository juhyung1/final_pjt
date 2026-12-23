import assert from 'node:assert/strict'
import test from 'node:test'
import { dateLabel } from '../src/features/progress/grass.ts'
import { rankWishes } from '../src/features/progress/wishRanking.ts'

const experience = (id, doneDate) => ({ id, doneDate })
const checkin = (experienceId, retryIntent) => ({ experienceId, retryIntent })

test('점수가 높은 경험부터이고 여러 번이면 평균(소수 첫째 자리)이다', () => {
  const items = rankWishes(
    [experience(1, '2026-12-01'), experience(2, '2026-12-02')],
    [checkin(1, 5), checkin(1, 4), checkin(1, 4), checkin(2, 5)],
  )
  assert.deepEqual(
    items.map((i) => [i.experience.id, i.score]),
    [
      [2, 5],
      [1, 4.3],
    ],
  )
})

test('점수가 같으면 최근 경험이 먼저다', () => {
  const items = rankWishes(
    [experience(1, '2026-12-01'), experience(2, '2026-12-09'), experience(3, '2026-12-09')],
    [checkin(1, 4), checkin(2, 4), checkin(3, 4)],
  )
  assert.deepEqual(
    items.map((i) => i.experience.id),
    [3, 2, 1],
  )
})

test('점수가 없거나 불러오지 않은 경험의 체크아웃은 넣지 않는다', () => {
  assert.deepEqual(
    rankWishes(
      [experience(1, '2026-12-01')],
      [checkin(1, null), checkin(9, 5), checkin(undefined, 5)],
    ),
    [],
  )
})

test('날짜 라벨은 월·일을 숫자로 읽기 좋게 바꾼다', () => {
  assert.equal(dateLabel('2026-12-04'), '12월 4일')
  assert.equal(dateLabel('오늘'), '오늘')
})
