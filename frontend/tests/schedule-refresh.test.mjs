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

test('목록 보기의 불러오는 중 표시는 달력의 loading 과 따로 둔다', async () => {
  const { readFileSync } = await import('node:fs')
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
  const page = read('../src/features/schedule/composables/useSchedulePage.ts')
  const view = read('../src/views/schedule/ScheduleView.vue')
  // 삭제·저장이 달력 요청 번호를 무효로 만들어도 목록 스피너는 자기 요청이 끝나면 풀린다
  assert.match(page, /const upcomingLoading = ref\(true\)/)
  assert.match(page, /finally \{\s*if \(mySeq === upcomingSeq\) upcomingLoading\.value = false/)
  assert.match(page, /\n\s+upcomingLoading,\n/)
  assert.match(view, /page\.upcomingLoading\.value && page\.upcoming\.value\.length === 0/)
  assert.doesNotMatch(view, /page\.loading\.value && page\.upcoming/)
})
