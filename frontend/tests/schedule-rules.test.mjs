import assert from 'node:assert/strict'
import test from 'node:test'
import {
  SCHEDULE_DATE_MAX,
  SCHEDULE_DATE_MIN,
  SCHEDULE_ERROR_MESSAGES,
  SCHEDULE_MEMO_MAX,
  SCHEDULE_TITLE_MAX,
  SCHEDULE_TYPES,
  buildSchedulePayload,
  dateLabel,
  defaultNewDate,
  emptyScheduleForm,
  formForOpen,
  formFromSchedule,
  groupByDate,
  isScheduleDate,
  isScheduleTime,
  isScheduleType,
  mergePostingChoices,
  monthLabel,
  monthOf,
  monthRange,
  normalizeSchedule,
  postingChoiceLabel,
  postingOptions,
  scheduleErrorMessage,
  scheduleTargetKey,
  scheduleTypeLabel,
  shiftMonth,
  timeLabel,
  validateSchedule,
} from '../src/api/scheduleRules.ts'

// 내 일정 값 규칙(백엔드 ScheduleService 와 같은 규칙)과 월 보기·공고 선택지 도우미를 직접 확인한다.

const valid = (extra = {}) => ({
  type: 'ETC',
  title: '일정',
  scheduleDate: '2026-12-10',
  scheduleTime: '',
  memo: '',
  postingId: '',
  ...extra,
})
const fields = (form) => validateSchedule(form).map((e) => e.field)

test('종류는 세 가지뿐이고 값·글자가 맞는다', () => {
  assert.deepEqual(
    SCHEDULE_TYPES.map((t) => t.value),
    ['DEADLINE', 'INTERVIEW', 'ETC'],
  )
  assert.equal(scheduleTypeLabel('DEADLINE'), '공고 마감')
  assert.equal(scheduleTypeLabel('INTERVIEW'), '면접')
  assert.equal(scheduleTypeLabel('ETC'), '기타')
  assert.equal(scheduleTypeLabel('MEETING'), '')
  assert.equal(isScheduleType('ETC'), true)
  for (const bad of ['', 'etc', ' ETC', 'MEETING', null, undefined])
    assert.equal(isScheduleType(bad), false)
})

test('시각은 HH:mm(00:00~23:59)만 받는다', () => {
  for (const ok of ['00:00', '09:05', '14:30', '23:59']) assert.equal(isScheduleTime(ok), true, ok)
  for (const bad of ['24:00', '25:00', '09:60', '9:30', '09:30:00', '0930', '오후 3시', '', null])
    assert.equal(isScheduleTime(bad), false, String(bad))
})

test('날짜는 달력에 있는 날이고 2000-01-01~2100-12-31 안이다', () => {
  for (const ok of [SCHEDULE_DATE_MIN, '2026-12-10', '2028-02-29', SCHEDULE_DATE_MAX])
    assert.equal(isScheduleDate(ok), true, ok)
  for (const bad of [
    '1999-12-31',
    '2101-01-01',
    '2026-02-30',
    '2027-02-29',
    '2026-13-01',
    '20261210',
    '내일',
    '',
  ])
    assert.equal(isScheduleDate(bad), false, bad)
})

test('검사: 올바른 입력은 오류가 없다 (제목 100자·메모 500자·시각 있음·없음)', () => {
  assert.deepEqual(validateSchedule(valid()), [])
  assert.deepEqual(validateSchedule(valid({ title: '가'.repeat(SCHEDULE_TITLE_MAX) })), [])
  assert.deepEqual(validateSchedule(valid({ memo: '나'.repeat(SCHEDULE_MEMO_MAX) })), [])
  assert.deepEqual(validateSchedule(valid({ scheduleTime: '14:30', postingId: '7' })), [])
})

test('검사: 칸마다 한 줄씩 오류를 낸다 (서버 fieldErrors 와 같은 모양)', () => {
  assert.deepEqual(fields(valid({ type: '' })), ['type'])
  assert.deepEqual(fields(valid({ type: 'MEETING' })), ['type'])
  assert.deepEqual(fields(valid({ title: '' })), ['title'])
  assert.deepEqual(fields(valid({ title: '   ' })), ['title'])
  assert.deepEqual(fields(valid({ title: '가'.repeat(SCHEDULE_TITLE_MAX + 1) })), ['title'])
  assert.deepEqual(fields(valid({ scheduleDate: '' })), ['scheduleDate'])
  assert.deepEqual(fields(valid({ scheduleDate: '2026-02-30' })), ['scheduleDate'])
  assert.deepEqual(fields(valid({ scheduleDate: '1999-12-31' })), ['scheduleDate'])
  assert.deepEqual(fields(valid({ scheduleDate: '2101-01-01' })), ['scheduleDate'])
  assert.deepEqual(fields(valid({ scheduleTime: '24:00' })), ['scheduleTime'])
  assert.deepEqual(fields(valid({ memo: '나'.repeat(SCHEDULE_MEMO_MAX + 1) })), ['memo'])
  const errors = validateSchedule(valid({ title: '', memo: '나'.repeat(501) }))
  assert.deepEqual(
    errors.map((e) => e.field),
    ['title', 'memo'],
  )
  assert.ok(errors.every((e) => typeof e.reason === 'string' && e.reason.length > 0))
})

test('검사: 제목·메모는 앞뒤 공백을 지운 글자 수로 센다', () => {
  assert.deepEqual(fields(valid({ title: ` ${'가'.repeat(SCHEDULE_TITLE_MAX)} ` })), [])
  assert.deepEqual(fields(valid({ memo: ` ${'나'.repeat(SCHEDULE_MEMO_MAX)}\n` })), [])
  assert.deepEqual(fields(valid({ title: `${'가'.repeat(SCHEDULE_TITLE_MAX)}나` })), ['title'])
})

test('요청 본문: 공백을 지우고 비면 null, 시각·공고가 없으면 null 이다', () => {
  assert.deepEqual(
    buildSchedulePayload(
      valid({ title: '  면접  ', memo: '  준비  ', scheduleTime: '14:30', postingId: '12' }),
    ),
    {
      type: 'ETC',
      title: '면접',
      scheduleDate: '2026-12-10',
      scheduleTime: '14:30',
      memo: '준비',
      postingId: 12,
    },
  )
  const bare = buildSchedulePayload(valid({ memo: '   ' }))
  assert.equal(bare.scheduleTime, null)
  assert.equal(bare.memo, null)
  assert.equal(bare.postingId, null)
  for (const bad of ['', 'abc', '0', '-3', '1.5'])
    assert.equal(buildSchedulePayload(valid({ postingId: bad })).postingId, null, bad)
})

test('응답 맞추기: 시각·메모·공고가 없으면 빈 값, 시각은 HH:mm 로 자른다', () => {
  assert.deepEqual(
    normalizeSchedule({
      id: 3,
      type: 'INTERVIEW',
      title: '면접',
      scheduleDate: '2026-12-10',
      scheduleTime: '14:30:00',
      memo: '메모',
      postingId: 9,
      postingTitle: '백엔드 신입',
      company: '테스트회사',
    }),
    {
      id: 3,
      type: 'INTERVIEW',
      title: '면접',
      scheduleDate: '2026-12-10',
      scheduleTime: '14:30',
      memo: '메모',
      postingId: 9,
      postingTitle: '백엔드 신입',
      company: '테스트회사',
    },
  )
  const bare = normalizeSchedule({
    id: 4,
    type: 'ETC',
    title: 't',
    scheduleDate: '2026-12-10',
    scheduleTime: null,
    memo: null,
    postingId: null,
    postingTitle: null,
  })
  assert.equal(bare.scheduleTime, '')
  assert.equal(bare.memo, '')
  assert.equal(bare.postingId, null)
  assert.equal(bare.postingTitle, '')
  assert.equal(bare.company, '')
})

test('입력칸 만들기: 새 일정은 빈 칸에 기본 날짜, 고치기는 저장된 값(공고는 select 값이라 문자열)', () => {
  assert.deepEqual(emptyScheduleForm('2026-12-10'), {
    type: '',
    title: '',
    scheduleDate: '2026-12-10',
    scheduleTime: '',
    memo: '',
    postingId: '',
  })
  const saved = normalizeSchedule({
    id: 3,
    type: 'DEADLINE',
    title: '마감',
    scheduleDate: '2026-12-20',
    scheduleTime: '18:00',
    memo: '메모',
    postingId: 9,
    postingTitle: '공고',
  })
  assert.deepEqual(formFromSchedule(saved), {
    type: 'DEADLINE',
    title: '마감',
    scheduleDate: '2026-12-20',
    scheduleTime: '18:00',
    memo: '메모',
    postingId: '9',
  })
  assert.equal(formFromSchedule(null).postingId, '')
})

test('오류 문구: 코드에 맞는 문구, 모르는 코드는 서버 문구, 아무것도 없으면 기본 문구', () => {
  assert.equal(
    scheduleErrorMessage({ code: 'SCHEDULE_LIMIT' }),
    SCHEDULE_ERROR_MESSAGES.SCHEDULE_LIMIT,
  )
  assert.match(scheduleErrorMessage({ code: 'SCHEDULE_LIMIT' }), /500개/)
  assert.equal(
    scheduleErrorMessage({ code: 'SCHEDULE_NOT_FOUND' }),
    SCHEDULE_ERROR_MESSAGES.SCHEDULE_NOT_FOUND,
  )
  assert.equal(scheduleErrorMessage({ code: 'SOMETHING_NEW', message: '서버 문구' }), '서버 문구')
  assert.equal(scheduleErrorMessage(null), '요청을 처리하지 못했어요.')
})

// ---------- 월 보기 ----------

test('월 도우미: 달 계산·첫날과 마지막 날(윤년 포함)·글자', () => {
  assert.equal(monthOf('2026-12-10'), '2026-12')
  assert.equal(shiftMonth('2026-12', 1), '2027-01')
  assert.equal(shiftMonth('2027-01', -1), '2026-12')
  assert.equal(shiftMonth('2026-03', -3), '2025-12')
  assert.equal(shiftMonth('2026-12', 0), '2026-12')
  assert.deepEqual(monthRange('2026-12'), { from: '2026-12-01', to: '2026-12-31' })
  assert.deepEqual(monthRange('2026-02'), { from: '2026-02-01', to: '2026-02-28' })
  assert.deepEqual(monthRange('2028-02'), { from: '2028-02-01', to: '2028-02-29' })
  assert.deepEqual(monthRange('2026-04'), { from: '2026-04-01', to: '2026-04-30' })
  assert.equal(monthLabel('2026-12'), '2026년 12월')
})

test('월 도우미: 서버가 받는 범위(2000-01~2100-12) 밖으로는 넘기지 않는다', () => {
  assert.equal(shiftMonth('2000-01', -1), null)
  assert.equal(shiftMonth('2000-01', 1), '2000-02')
  assert.equal(shiftMonth('2100-12', 1), null)
  assert.equal(shiftMonth('2100-12', -1), '2100-11')
})

test('날짜 글자: 월·일·요일 (기기 시간대와 상관없이 UTC 로 계산)', () => {
  assert.equal(dateLabel('2026-12-10'), '12월 10일 (목)')
  assert.equal(dateLabel('2026-12-05'), '12월 5일 (토)')
  assert.equal(dateLabel('2026-12-06'), '12월 6일 (일)')
  assert.equal(dateLabel('2028-02-29'), '2월 29일 (화)')
  assert.equal(timeLabel('14:30'), '14:30')
  assert.equal(timeLabel(''), '시각 미정')
  assert.equal(timeLabel(null), '시각 미정')
})

test('새 일정의 기본 날짜: 이번 달을 보고 있으면 오늘, 다른 달이면 그 달 1일', () => {
  assert.equal(defaultNewDate('2026-12', '2026-12-05'), '2026-12-05')
  assert.equal(defaultNewDate('2027-01', '2026-12-05'), '2027-01-01')
  assert.equal(defaultNewDate('2026-11', '2026-12-05'), '2026-11-01')
})

test('날짜별로 묶기: 서버가 준 순서를 바꾸지 않고 같은 날짜끼리만 묶는다', () => {
  const item = (id, scheduleDate, scheduleTime = '') => ({
    id,
    scheduleDate,
    scheduleTime,
    title: `일정 ${id}`,
  })
  const groups = groupByDate([
    item(1, '2026-12-09'),
    item(2, '2026-12-10'),
    item(3, '2026-12-10', '09:00'),
    item(4, '2026-12-11'),
  ])
  assert.deepEqual(
    groups.map((g) => [g.date, g.label, g.items.map((i) => i.id)]),
    [
      ['2026-12-09', '12월 9일 (수)', [1]],
      ['2026-12-10', '12월 10일 (목)', [2, 3]],
      ['2026-12-11', '12월 11일 (금)', [4]],
    ],
  )
  assert.deepEqual(groupByDate([]), [])
})

// ---------- 공고 연결 선택지 ----------

test('공고 선택지: 지원 현황 공고가 먼저, 관심 공고가 뒤, 같은 공고는 한 번만', () => {
  const app = (postingId, title) => ({
    id: postingId * 10,
    postingId,
    title,
    company: `회사 ${postingId}`,
  })
  const scrap = (postingId, title) => ({
    id: postingId * 100,
    postingId,
    title,
    company: `회사 ${postingId}`,
  })
  const choices = mergePostingChoices(
    [app(3, '지원 3'), app(1, '지원 1')],
    [scrap(1, '관심 1'), scrap(2, '관심 2')],
  )
  assert.deepEqual(
    choices.map((c) => [c.postingId, c.title]),
    [
      [3, '지원 3'],
      [1, '지원 1'],
      [2, '관심 2'],
    ],
  )
  assert.deepEqual(mergePostingChoices(), [])
  assert.deepEqual(mergePostingChoices([{ title: 'id 없음' }, null], []), [])
  assert.equal(
    postingChoiceLabel({ postingId: 1, title: '백엔드', company: '회사 A' }),
    '회사 A · 백엔드',
  )
  assert.equal(postingChoiceLabel({ postingId: 1, title: '백엔드', company: '' }), '백엔드')
})

test('공고 선택지: 수정 중인 일정의 공고가 선택지 밖이면 맨 앞에 더하고 안이면 그대로 둔다', () => {
  const choices = [{ postingId: 1, title: '공고 1', company: '회사' }]
  assert.equal(postingOptions(choices, null), choices)
  assert.equal(postingOptions(choices, { postingId: null }), choices)
  assert.equal(postingOptions(choices, { postingId: 1, postingTitle: '공고 1' }), choices)
  const extended = postingOptions(choices, { postingId: 9, postingTitle: '밖의 공고' })
  assert.deepEqual(
    extended.map((c) => [c.postingId, c.title]),
    [
      [9, '밖의 공고'],
      [1, '공고 1'],
    ],
  )
  assert.equal(choices.length, 1)
  assert.equal(postingOptions([], { postingId: 9, postingTitle: '' })[0].title, '연결한 공고')
})

// ---------- 저장 실패 뒤 입력 되돌리기 ----------

test('입력창 대상 열쇠: 새 일정은 new, 고치기는 일정 번호 글자', () => {
  assert.equal(scheduleTargetKey(null), 'new')
  assert.equal(scheduleTargetKey(undefined), 'new')
  assert.equal(scheduleTargetKey({}), 'new')
  assert.equal(scheduleTargetKey({ id: 5 }), '5')
  assert.equal(scheduleTargetKey({ id: 0 }), '0', '번호 0 도 고치기 대상이다')
  assert.notEqual(scheduleTargetKey({ id: 5 }), scheduleTargetKey({ id: 6 }))
})

test('입력창을 열 때 채울 값: 초안이 있으면 초안의 복사본, 없으면 고치기는 저장된 값, 새 일정은 빈 칸에 기본 날짜', () => {
  const saved = normalizeSchedule({
    id: 3,
    type: 'DEADLINE',
    title: '마감',
    scheduleDate: '2026-12-20',
    scheduleTime: '18:00',
    memo: '메모',
    postingId: 9,
    postingTitle: '공고',
  })
  const draft = {
    type: 'ETC',
    title: '쓰던 제목',
    scheduleDate: '2026-12-21',
    scheduleTime: '',
    memo: '쓰던 메모',
    postingId: '',
  }
  // 초안이 있으면 새 일정이든 고치기든 초안을 쓴다
  assert.deepEqual(formForOpen({ schedule: saved, draft }), draft)
  assert.deepEqual(formForOpen({ schedule: null, defaultDate: '2026-12-05', draft }), draft)
  const copy = formForOpen({ draft })
  assert.notEqual(copy, draft, '초안 객체를 그대로 돌려주지 않는다')
  copy.title = '입력창에서 고침'
  assert.equal(draft.title, '쓰던 제목')
  // 초안이 없으면 지금까지처럼
  assert.deepEqual(formForOpen({ schedule: saved }), formFromSchedule(saved))
  assert.deepEqual(
    formForOpen({ schedule: null, defaultDate: '2026-12-05' }),
    emptyScheduleForm('2026-12-05'),
  )
  assert.deepEqual(formForOpen({ schedule: saved, draft: null }), formFromSchedule(saved))
  assert.deepEqual(formForOpen(), emptyScheduleForm(''))
})
