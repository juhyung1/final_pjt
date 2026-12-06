import assert from 'node:assert/strict'
import test from 'node:test'
import { EXPLORE_GOALS, toExploreGoalField } from '../src/features/account/exploreGoals.ts'

test('선택지는 서버가 받는 세 값이다', () => {
  assert.deepEqual(
    EXPLORE_GOALS.map((goal) => goal.value),
    ['BROAD', 'COMPARE', 'PREPARE'],
  )
})

test('허용 값은 그대로, 비어 있으면 미선택이다', () => {
  assert.deepEqual(toExploreGoalField('COMPARE'), { value: 'COMPARE', legacy: null })
  assert.deepEqual(toExploreGoalField(null), { value: '', legacy: null })
  assert.deepEqual(toExploreGoalField(''), { value: '', legacy: null })
})

test('검사 전에 자유 입력으로 저장된 값은 비우고 옛 값을 알려 준다(그대로 다시 보내면 400)', () => {
  assert.deepEqual(toExploreGoalField('EXPLORE'), { value: '', legacy: 'EXPLORE' })
  assert.deepEqual(toExploreGoalField('broad'), { value: '', legacy: 'broad' })
})
