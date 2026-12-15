import assert from 'node:assert/strict'
import test from 'node:test'
import { barPercent, formatLatency, formatRate, shortDate } from '../src/features/admin/adminDashboardText.ts'
import { handleAdminRequest } from '../src/api/mock/admin.js'

test('비율·지연·날짜 글자', () => {
  assert.equal(formatRate(0.0741), '7.4%')
  assert.equal(formatRate(0), '0.0%')
  assert.equal(formatLatency(null), '-')
  assert.equal(formatLatency(1830), '1,830ms')
  assert.equal(shortDate('2026-12-05'), '12/5')
})

test('막대 비율은 최댓값 기준이고 전부 0 이면 0', () => {
  const days = [{ date: 'a', calls: 0 }, { date: 'b', calls: 50 }, { date: 'c', calls: 100 }]
  assert.deepEqual(days.map((d) => barPercent(d, days)), [0, 50, 100])
  const zero = [{ date: 'a', calls: 0 }]
  assert.equal(barPercent(zero[0], zero), 0)
})

test('mock 대시보드는 운영자만 받는다', () => {
  const call = (o) => handleAdminRequest({ method: 'get', url: '/admin/dashboard', params: {}, ...o })
  assert.equal(call({ isAdmin: false, loggedIn: false }).status, 401)
  assert.equal(call({ isAdmin: false, loggedIn: true }).status, 403)
  const ok = call({ isAdmin: true, loggedIn: true })
  assert.equal(ok.status, 200)
  assert.equal(ok.data.dailyCalls.length, 7)
})
