import assert from 'node:assert/strict'
import test from 'node:test'
import {
  callPoints,
  chartTop,
  dashboardStats,
  formatLatency,
  formatRate,
  shortDate,
  todoItems,
} from '../src/features/admin/adminDashboardText.ts'
import { handleAdminRequest } from '../src/api/mock/admin.js'

test('비율·지연·날짜 글자', () => {
  assert.equal(formatRate(0.0741), '7.4%')
  assert.equal(formatRate(0), '0.0%')
  assert.equal(formatLatency(null), '-')
  assert.equal(formatLatency(1830), '1,830ms')
  assert.equal(shortDate('2026-12-05'), '12/5')
})

test('그래프 눈금은 최댓값 이상인 1·2·5 단위이고 점은 그 눈금 안에 놓인다', () => {
  assert.deepEqual([0, 1, 2, 3, 41, 100, 101, 900].map(chartTop), [2, 2, 2, 5, 50, 100, 200, 1000])
  const points = callPoints([
    { date: 'a', calls: 0 },
    { date: 'b', calls: 25 },
    { date: 'c', calls: 50 },
  ])
  assert.deepEqual(points.map((p) => [p.x, p.y]), [[0, 100], [50, 50], [100, 0]])
  assert.deepEqual(callPoints([{ date: 'a', calls: 0 }]).map((p) => [p.x, p.y]), [[50, 100]])
})

test('큰 숫자 4개: 어제 호출은 최근 7일의 끝에서 두 번째 값이다', () => {
  const { data } = handleAdminRequest({ method: 'get', url: '/admin/dashboard', isAdmin: true, loggedIn: true })
  assert.deepEqual(dashboardStats(data).map((s) => [s.label, s.value, s.note]), [
    ['회원', '128', '오늘 신규 +3'],
    ['오늘 활성', '9', '오늘 AI를 쓴 회원'],
    ['오늘 AI 호출', '27', '어제 38회'],
    ['오늘 AI 오류', '2', '호출의 7.4%'],
  ])
})

test('처리할 일의 공고 건수는 링크가 여는 목록의 건수와 같다', () => {
  const call = (url, params) =>
    handleAdminRequest({ method: 'get', url, params, isAdmin: true, loggedIn: true }).data
  const items = todoItems(call('/admin/dashboard').todo)
  assert.deepEqual(items.map((i) => i.label), ['검수 대기', '추출 실패 공고', '추출 전 공고', '요약 없는 공고'])
  for (const item of items.slice(1, 3))
    assert.equal(call('/admin/postings', item.to.query).totalElements, item.count)
  assert.equal(call('/admin/requirements', {}).totalElements, items[0].count)
})

test('mock 대시보드는 운영자만 받는다', () => {
  const call = (o) => handleAdminRequest({ method: 'get', url: '/admin/dashboard', params: {}, ...o })
  assert.equal(call({ isAdmin: false, loggedIn: false }).status, 401)
  assert.equal(call({ isAdmin: false, loggedIn: true }).status, 403)
  const ok = call({ isAdmin: true, loggedIn: true })
  assert.equal(ok.status, 200)
  assert.equal(ok.data.dailyCalls.length, 7)
})
