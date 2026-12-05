import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  APPLICATION_ERROR_MESSAGES,
  APPLICATION_MEMO_MAX,
  APPLICATION_PAGE_SIZE,
  APPLICATION_STATUSES,
  APPLICATION_STATUS_FILTERS,
  APPLIED_MAX,
  APPLIED_MIN,
  allowsAppliedAt,
  applicationErrorMessage,
  applicationStatusLabel,
  buildApplicationPayload,
  expiredOn,
  fieldErrorsToMap,
  formFromApplication,
  isApplicationStatus,
  isRealDate,
  isSameAsSaved,
  normalizeApplication,
  updatedAtText,
  validateApplication,
} from '../src/api/applicationRules.js'

// 지원 상태(JL19) 규칙: 값 목록·길이·지원일 범위는 백엔드와 같아야 한다. 아래 첫 테스트가 백엔드 소스에서 값을 읽어 어긋남을 잡는다.

const BACKEND = new URL(
  '../../backend/src/main/java/com/ssafy/jobslab/domain/application/',
  import.meta.url,
)
const dtos = readFileSync(new URL('dto/ApplicationDtos.java', BACKEND), 'utf8')
const service = readFileSync(new URL('service/ApplicationService.java', BACKEND), 'utf8')

test('상태 값 목록·메모 길이·쪽 크기·지원일 범위가 백엔드 소스와 같다', () => {
  const list = /STATUSES = List\.of\(PLANNED, ([^)]*)\)/.exec(dtos)
  assert.ok(list, '백엔드 STATUSES 를 찾지 못했다')
  const backend = ['PLANNED', ...[...list[1].matchAll(/"([A-Z]+)"/g)].map((m) => m[1])]
  assert.deepEqual(
    APPLICATION_STATUSES.map((s) => s.value),
    backend,
  )
  assert.equal(APPLICATION_MEMO_MAX, Number(/MEMO_MAX = (\d+)/.exec(dtos)[1]))
  assert.equal(50, Number(/MAX_PAGE_SIZE = (\d+)/.exec(dtos)[1]))
  assert.ok(APPLICATION_PAGE_SIZE >= 1 && APPLICATION_PAGE_SIZE <= 50)
  const [, y1, m1, d1] = /APPLIED_MIN = LocalDate\.of\((\d+), (\d+), (\d+)\)/.exec(service)
  const [, y2, m2, d2] = /APPLIED_MAX = LocalDate\.of\((\d+), (\d+), (\d+)\)/.exec(service)
  const pad = (n) => String(n).padStart(2, '0')
  assert.equal(APPLIED_MIN, `${y1}-${pad(m1)}-${pad(d1)}`)
  assert.equal(APPLIED_MAX, `${y2}-${pad(m2)}-${pad(d2)}`)
})

test('상태마다 글자가 있고 거르기 선택지는 전체 + 다섯 상태다', () => {
  for (const s of APPLICATION_STATUSES) {
    assert.ok(s.label)
    assert.equal(applicationStatusLabel(s.value), s.label)
    assert.equal(isApplicationStatus(s.value), true)
  }
  assert.equal(applicationStatusLabel('HIRED'), '')
  assert.equal(isApplicationStatus('applied'), false)
  assert.deepEqual(
    APPLICATION_STATUS_FILTERS.map((f) => f.value),
    ['', 'PLANNED', 'APPLIED', 'INTERVIEW', 'OFFER', 'REJECTED'],
  )
})

test('지원일은 지원 예정과 상태 미선택에서만 둘 수 없다', () => {
  assert.equal(allowsAppliedAt('PLANNED'), false)
  assert.equal(allowsAppliedAt(''), false)
  assert.equal(allowsAppliedAt('HIRED'), false)
  for (const s of ['APPLIED', 'INTERVIEW', 'OFFER', 'REJECTED'])
    assert.equal(allowsAppliedAt(s), true)
})

test('isRealDate 는 달력에 있는 yyyy-MM-dd 만 받는다', () => {
  for (const ok of ['2026-12-01', '2024-02-29', '2000-01-01', '2100-12-31'])
    assert.equal(isRealDate(ok), true, ok)
  for (const bad of [
    '2026-13-01',
    '2026-02-30',
    '2025-02-29',
    '20261201',
    '2026-1-1',
    '2026-12-01T10:00:00',
    '어제',
    '',
    ' 2026-12-01',
  ])
    assert.equal(isRealDate(bad), false, bad)
})

// 값 검사 표: 백엔드 ApplicationApiTest 의 표와 같은 줄이다.
const CASES = [
  ['정상 지원 예정', { status: 'PLANNED', memo: '', appliedAt: '' }, []],
  ['정상 지원 완료+지원일', { status: 'APPLIED', memo: '메모', appliedAt: '2026-12-01' }, []],
  ['상태 없음', { memo: '' }, ['status']],
  ['상태 빈 문자열', { status: '' }, ['status']],
  ['모르는 상태', { status: 'HIRED' }, ['status']],
  ['소문자 상태', { status: 'applied' }, ['status']],
  ['메모 500자', { status: 'APPLIED', memo: '가'.repeat(500) }, []],
  ['메모 501자', { status: 'APPLIED', memo: '가'.repeat(501) }, ['memo']],
  ['앞뒤 공백을 지우면 500자', { status: 'APPLIED', memo: ` ${'가'.repeat(500)} ` }, []],
  ['지원일 월 오류', { status: 'APPLIED', appliedAt: '2026-13-01' }, ['appliedAt']],
  ['지원일 없는 날짜', { status: 'APPLIED', appliedAt: '2026-02-30' }, ['appliedAt']],
  ['지원일 구분자 없음', { status: 'APPLIED', appliedAt: '20261201' }, ['appliedAt']],
  ['지원일 2000년 전', { status: 'APPLIED', appliedAt: '1999-12-31' }, ['appliedAt']],
  ['지원일 2100년 뒤', { status: 'APPLIED', appliedAt: '2101-01-01' }, ['appliedAt']],
  ['지원 예정에는 지원일 없음', { status: 'PLANNED', appliedAt: '2026-12-01' }, ['appliedAt']],
  ['상태와 메모가 둘 다 틀림', { status: 'X', memo: '가'.repeat(501) }, ['status', 'memo']],
]
for (const [name, form, fields] of CASES) {
  test(`validateApplication: ${name}`, () => {
    assert.deepEqual(
      validateApplication(form).map((e) => e.field),
      fields,
    )
  })
}

test('오류 모양은 서버 fieldErrors 와 같고 map 으로 바꾼다', () => {
  const errors = validateApplication({ status: 'X', memo: '가'.repeat(501) })
  for (const e of errors) assert.deepEqual(Object.keys(e).sort(), ['field', 'reason'])
  const map = fieldErrorsToMap([...errors, { field: 'status', reason: '두 번째' }])
  assert.deepEqual(Object.keys(map).sort(), ['memo', 'status'])
  assert.equal(map.status, errors[0].reason)
  assert.deepEqual(fieldErrorsToMap(undefined), {})
})

test('buildApplicationPayload: 메모 공백 제거·빈 메모 null·지원 예정은 지원일 null', () => {
  assert.deepEqual(
    buildApplicationPayload({ status: 'APPLIED', memo: '  메모 \n', appliedAt: ' 2026-12-01 ' }),
    {
      status: 'APPLIED',
      memo: '메모',
      appliedAt: '2026-12-01',
    },
  )
  assert.deepEqual(buildApplicationPayload({ status: 'APPLIED', memo: '   ', appliedAt: '' }), {
    status: 'APPLIED',
    memo: null,
    appliedAt: null,
  })
  assert.deepEqual(
    buildApplicationPayload({ status: 'PLANNED', memo: 'x', appliedAt: '2026-12-01' }),
    {
      status: 'PLANNED',
      memo: 'x',
      appliedAt: null,
    },
  )
  assert.deepEqual(Object.keys(buildApplicationPayload({ status: 'OFFER' })).sort(), [
    'appliedAt',
    'memo',
    'status',
  ])
})

const SERVER = {
  id: 7,
  postingId: 3,
  title: '백엔드 신입',
  company: '회사',
  expiresAt: '2099-12-31',
  expired: false,
  status: 'INTERVIEW',
  memo: null,
  appliedAt: '2026-12-01',
  updatedAt: '2026-12-05T10:30:15',
}

test('normalizeApplication: 없는 메모·지원일은 빈 문자열, 마감 여부는 서버 값', () => {
  const a = normalizeApplication(SERVER)
  assert.equal(a.memo, '')
  assert.equal(a.appliedAt, '2026-12-01')
  assert.equal(a.expired, false)
  assert.deepEqual(Object.keys(a).sort(), [
    'appliedAt',
    'company',
    'expired',
    'expiresAt',
    'id',
    'memo',
    'postingId',
    'status',
    'title',
    'updatedAt',
  ])
  const b = normalizeApplication({
    ...SERVER,
    appliedAt: null,
    expired: undefined,
    expiresAt: undefined,
  })
  assert.equal(b.appliedAt, '')
  assert.equal(b.expired, null)
  assert.equal(b.expiresAt, null)
  assert.equal(
    normalizeApplication({ ...SERVER, appliedAt: '2026-12-01T00:00:00' }).appliedAt,
    '2026-12-01',
  )
})

test('formFromApplication·isSameAsSaved: 저장한 값과 입력이 같을 때만 같다', () => {
  assert.deepEqual(formFromApplication(null), { status: '', memo: '', appliedAt: '' })
  const saved = normalizeApplication({ ...SERVER, memo: '메모' })
  const form = formFromApplication(saved)
  assert.equal(isSameAsSaved(form, saved), true)
  assert.equal(isSameAsSaved({ ...form, memo: '메모 ' }, saved), true) // 공백은 보낼 때 지운다
  assert.equal(isSameAsSaved({ ...form, memo: '다른 메모' }, saved), false)
  assert.equal(isSameAsSaved({ ...form, status: 'OFFER' }, saved), false)
  assert.equal(isSameAsSaved({ ...form, appliedAt: '' }, saved), false)
  // 저장한 것이 없으면 입력이 비어 있을 때만 같다
  assert.equal(isSameAsSaved(formFromApplication(null), null), true)
  assert.equal(isSameAsSaved({ status: 'PLANNED', memo: '', appliedAt: '' }, null), false)
})

test('expiredOn: 마감일이 오늘보다 이전일 때만 true', () => {
  assert.equal(expiredOn('2026-12-02', '2026-12-03'), true)
  assert.equal(expiredOn('2026-12-03', '2026-12-03'), false)
  assert.equal(expiredOn(null, '2026-12-03'), false)
  assert.equal(expiredOn(undefined, '2026-12-03'), false)
})

test('updatedAtText: 서울 시각을 분까지 보여 주고 이상한 값은 빈 문자열', () => {
  assert.equal(updatedAtText('2026-12-05T10:30:15'), '2026-12-05 10:30')
  assert.equal(updatedAtText('2026-12-05 10:30:15'), '2026-12-05 10:30')
  assert.equal(updatedAtText(null), '')
  assert.equal(updatedAtText('어제'), '')
})

test('오류 문구: 표에 있는 코드는 표 문구, 없으면 서버 문구, 그것도 없으면 기본 문구', () => {
  for (const code of Object.keys(APPLICATION_ERROR_MESSAGES)) {
    assert.equal(
      applicationErrorMessage({ code, message: '서버' }),
      APPLICATION_ERROR_MESSAGES[code],
    )
  }
  assert.equal(
    applicationErrorMessage({ code: 'INVALID_APPLIED_AT', message: '서버 문구' }),
    '서버 문구',
  )
  assert.equal(applicationErrorMessage({ code: 'X' }), '요청을 처리하지 못했어요.')
  assert.equal(applicationErrorMessage(null), '요청을 처리하지 못했어요.')
})
