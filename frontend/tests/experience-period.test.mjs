import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  EXPERIENCE_MIN_DATE,
  dateRangeError,
  filterRangeError,
  formatPeriod,
  periodError,
} from '../src/utils/experiencePeriod.ts'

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

// 12/21 QA: 경험 날짜는 2000-01-01 ~ 오늘만 고를 수 있다. 오늘은 인자로 받아 날짜에 따라 테스트가 바뀌지 않게 한다.
test('경험 날짜 범위: 2000-01-01 ~ 오늘은 통과, 그 밖은 오류', () => {
  const today = '2026-12-21'
  assert.equal(EXPERIENCE_MIN_DATE, '2000-01-01')
  assert.equal(dateRangeError('2000-01-01', today, '시작일'), '')
  assert.equal(dateRangeError(today, today, '시작일'), '')
  assert.match(dateRangeError('1999-12-31', today, '시작일'), /^시작일은 2000년 1월 1일부터/)
  assert.match(dateRangeError('2026-12-22', today, '시작일'), /^시작일은 오늘 이후로 고를 수 없어요/)
  assert.equal(dateRangeError('', today, '시작일'), '')
  assert.match(periodError({ doneDate: '2026-12-01', endDate: '2026-12-22' }, today), /^종료일은 오늘 이후/)
  assert.equal(periodError({ doneDate: '2026-12-01', endDate: '2026-12-21' }, today), '')
  // 오늘을 넘기지 않는 옛 호출은 범위를 보지 않는다
  assert.equal(periodError({ doneDate: '2026-12-01', endDate: '2099-01-01' }), '')
})

test('경험 저장 검사(validateExperience)는 시작일·종료일 모두 오늘을 넘겨 범위를 본다', () => {
  // api/experiences.ts 는 http 클라이언트를 불러서 node 테스트로 직접 부를 수 없다. 범위 규칙은 위 util 테스트가 맡는다.
  const src = readFileSync(new URL('../src/api/experiences.ts', import.meta.url), 'utf8')
  // 서버와 같은 서울 날짜를 쓴다(브라우저 시간대 날짜 todayString 이 아님)
  assert.match(src, /today: string = seoulToday\(\)/)
  assert.doesNotMatch(src, /todayString/)
  assert.match(src, /dateRangeError\(payload\.doneDate, today, '시작일'\)/)
  assert.match(src, /periodError\(\s*\{[^}]+\},\s*today,\s*\)/)
})

test('경험 작성 폼의 시작일·종료일 달력은 2000-01-01 ~ 오늘로 막는다', () => {
  const src = readFileSync(
    new URL('../src/features/experience/components/ExperienceFormFields.vue', import.meta.url),
    'utf8',
  )
  assert.match(src, /:min="EXPERIENCE_MIN_DATE"\s+:max="today"/)
  assert.match(src, /:min="form\.doneDate \|\| EXPERIENCE_MIN_DATE"\s+:max="today"/)
  assert.match(src, /const today = seoulToday\(\)/)
})

test('경험 작성 폼의 시작일 기본값·초기화도 서울 날짜다(달력 max 를 넘지 않게)', () => {
  const src = readFileSync(
    new URL('../src/features/experience/composables/useExperienceForm.ts', import.meta.url),
    'utf8',
  )
  assert.match(src, /doneDate: seoulToday\(\),/)
  assert.match(src, /form\.doneDate = seoulToday\(\)/)
  assert.doesNotMatch(src, /todayString/)
})

// 12/21 QA 2차 2번: 목록 필터(기간 시작·끝)와 빠른 선택도 같은 범위로 막는다.
test('목록 필터 기간 검사: 범위 밖 시작·끝과 순서 오류를 잡는다', () => {
  const today = '2026-12-21'
  assert.equal(filterRangeError('', '', today), '')
  assert.equal(filterRangeError('2000-01-01', today, today), '')
  assert.match(filterRangeError('1999-12-31', '', today), /^기간 시작은 2000년 1월 1일부터/)
  assert.match(filterRangeError('', '2026-12-22', today), /^기간 끝은 오늘 이후로 고를 수 없어요/)
  assert.match(filterRangeError('2026-12-20', '2026-12-10', today), /^시작일이 끝나는 날짜보다 늦어요/)
  assert.match(filterRangeError('2027-01-01', '2027-02-01', today), /^기간 시작은 오늘 이후/)
})

test('경험 목록 필터 달력은 2000-01-01 ~ 오늘로 막고 빠른 선택도 오늘까지로 자른다', () => {
  const bar = readFileSync(
    new URL('../src/features/experience/components/ExperienceFilterBar.vue', import.meta.url),
    'utf8',
  )
  assert.match(bar, /:min="EXPERIENCE_MIN_DATE"\s+:max="today"/)
  assert.match(bar, /:min="filters\.from \|\| EXPERIENCE_MIN_DATE"\s+:max="today"/)
  assert.match(bar, /:max-date="today"/)
  assert.match(bar, /const today = seoulToday\(\)/)
  const list = readFileSync(
    new URL('../src/features/experience/composables/useExperienceList.ts', import.meta.url),
    'utf8',
  )
  assert.match(list, /filterRangeError\(filters\.from, filters\.to, seoulToday\(\)\)/)
})
