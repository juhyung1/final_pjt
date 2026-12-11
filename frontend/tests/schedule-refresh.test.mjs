import assert from 'node:assert/strict'
import test from 'node:test'
import {
  NOTHING_STALE,
  refreshPlan,
  viewSwitchPlan,
} from '../src/features/schedule/scheduleRefresh.ts'

const count = (loads) => Object.values(loads).filter(Boolean).length

test('저장 직후에는 보이는 보기 하나만 받는다', () => {
  const list = refreshPlan(false, false)
  assert.deepEqual(list.loads, { month: false, upcoming: true, past: false })
  assert.equal(count(list.loads), 1)
  const calendar = refreshPlan(true, true)
  assert.deepEqual(calendar.loads, { month: true, upcoming: false, past: false })
})

test('지난 일정을 펼쳐 둔 목록 보기는 다가오는·지난 일정을 함께 받는다', () => {
  assert.deepEqual(refreshPlan(false, true).loads, { month: false, upcoming: true, past: true })
})

test('다른 보기는 오래된 것으로 표시했다가 옮겨 갈 때 한 번만 받는다', () => {
  const afterSaveInList = refreshPlan(false, false).stale
  assert.deepEqual(afterSaveInList, { month: true, upcoming: false })
  const toCalendar = viewSwitchPlan(true, afterSaveInList, false)
  assert.equal(toCalendar.loads.month, true)
  assert.deepEqual(toCalendar.stale, NOTHING_STALE)
  // 다시 목록으로 가도 새로 받지 않는다
  const back = viewSwitchPlan(false, toCalendar.stale, false)
  assert.equal(count(back.loads), 0)
})

test('달력에서 저장한 뒤 목록으로 옮기면 다가오는 일정(펼쳤다면 지난 일정도)을 받는다', () => {
  const stale = refreshPlan(true, false).stale
  assert.deepEqual(viewSwitchPlan(false, stale, true).loads, {
    month: false,
    upcoming: true,
    past: true,
  })
  assert.equal(count(viewSwitchPlan(false, NOTHING_STALE, true).loads), 0)
})
