import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { formatPeriod, periodError } from '../src/utils/experiencePeriod.ts'

test('기간 글: 하루짜리·기간·진행 중', () => {
  assert.equal(formatPeriod({ doneDate: '2026-11-02' }), '2026.11.02')
  assert.equal(formatPeriod({ doneDate: '2026-11-02', endDate: '2026-11-02' }), '2026.11.02')
  assert.equal(
    formatPeriod({ doneDate: '2026-11-02', endDate: '2026-11-20' }),
    '2026.11.02 ~ 2026.11.20',
  )
  assert.equal(formatPeriod({ doneDate: '2026-11-02', ongoing: true }), '2026.11.02 ~ 진행 중')
})

test('종료일 검사: 시작일보다 빠르면 오류, 같은 날·비움은 통과, 진행 중과 함께면 오류', () => {
  assert.equal(periodError({ doneDate: '2026-11-02', endDate: '' }), '')
  assert.equal(periodError({ doneDate: '2026-11-02', endDate: null }), '')
  assert.equal(periodError({ doneDate: '2026-11-02', endDate: '2026-11-02' }), '')
  assert.notEqual(periodError({ doneDate: '2026-11-02', endDate: '2026-11-01' }), '')
  assert.notEqual(periodError({ doneDate: '2026-11-02', endDate: '2026-11-05', ongoing: true }), '')
})

// api/experiences.ts 는 axios 를 불러와 node 테스트에서 직접 열 수 없어, 종류 목록은 소스 글자로 확인한다.
test('기존 종류 값은 그대로 있고 새 종류가 더해졌다', () => {
  const src = readFileSync(new URL('../src/api/experiences.ts', import.meta.url), 'utf8')
  for (const v of ['CLASS', 'ASSIGNMENT', 'PROJECT', 'SELF'])
    assert.ok(src.includes(`value: '${v}'`))
  for (const v of ['INTERN', 'ACTIVITY', 'CONTEST', 'CERT', 'PARTTIME', 'OTHER'])
    assert.ok(src.includes(`value: '${v}'`))
})
