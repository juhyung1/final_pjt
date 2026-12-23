import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildCalendar,
  calendarMonths,
  dateOf,
  dayNumber,
  goalReached,
  lastCertifiableDate,
  monthRecords,
  progressLabel,
  progressValueText,
  seoulToday,
  summarizeStreak,
} from '../src/api/challengeStreak.ts'

const certs = (...dates) => dates.map((activityDate, i) => ({ id: i + 1, activityDate }))
const base = {
  startDate: '2026-11-25',
  endDate: '2026-12-20',
  period: 'ONGOING',
  today: '2026-12-03',
  achieved: 0,
  targetCount: 3,
}
const run = (dates, extra = {}) =>
  summarizeStreak({ ...base, certifications: certs(...dates), ...extra })

test('날짜 변환: 왕복, 월말·연말·윤년 경계, 잘못된 값은 null', () => {
  assert.equal(dateOf(dayNumber('2026-12-31') + 1), '2027-01-01')
  assert.equal(dateOf(dayNumber('2028-02-28') + 1), '2028-02-29')
  assert.equal(dateOf(dayNumber('2026-02-28') + 1), '2026-03-01')
  assert.equal(dayNumber('2026-02-30'), null)
  assert.equal(dayNumber('2026-1-3'), null)
  assert.equal(dayNumber(''), null)
  assert.equal(dayNumber(undefined), null)
})

test('오늘(Asia/Seoul): UTC 15시 이후는 서울 기준 다음 날', () => {
  assert.equal(seoulToday(new Date('2026-12-02T14:59:00Z')), '2026-12-02')
  assert.equal(seoulToday(new Date('2026-12-02T15:00:00Z')), '2026-12-03')
})

test('같은 날 여러 건은 1일, 빈 입력은 0', () => {
  const r = run(['2026-11-28', '2026-11-28', '2026-11-28'])
  assert.equal(r.recordedDays, 1)
  assert.equal(r.longestStreak, 1)
  const empty = run([])
  assert.equal(empty.recordedDays, 0)
  assert.equal(empty.longestStreak, 0)
  assert.equal(empty.currentStreak, 0)
  assert.equal(summarizeStreak({ ...base, certifications: undefined }).recordedDays, 0)
})

test('하루 건너뛰면 최장 연속이 끊긴다', () => {
  const r = run(['2026-11-26', '2026-11-27', '2026-11-28', '2026-11-30', '2026-12-01'])
  assert.equal(r.recordedDays, 5)
  assert.equal(r.longestStreak, 3)
})

test('월말·연말 경계를 넘는 연속', () => {
  const r = run(['2026-11-30', '2026-12-01', '2026-12-02'], { startDate: '2026-11-25' })
  assert.equal(r.longestStreak, 3)
  const year = summarizeStreak({
    ...base,
    startDate: '2026-12-25',
    endDate: '2027-01-10',
    today: '2027-01-02',
    certifications: certs('2026-12-31', '2027-01-01', '2027-01-02'),
  })
  assert.equal(year.longestStreak, 3)
  assert.equal(year.currentStreak, 3)
})

test('현재 연속: 오늘 기록이 있으면 오늘까지, 없으면 어제까지, 어제도 없으면 0', () => {
  assert.equal(run(['2026-12-01', '2026-12-02', '2026-12-03']).currentStreak, 3)
  assert.equal(run(['2026-12-01', '2026-12-02']).currentStreak, 2)
  assert.equal(run(['2026-11-30']).currentStreak, 0)
  assert.equal(run(['2026-12-03']).currentStreak, 1)
})

test('현재 연속은 진행 중일 때만(시작 전·끝남은 null)', () => {
  assert.equal(run(['2026-12-02'], { period: 'ENDED' }).currentStreak, null)
  assert.equal(run([], { period: 'UPCOMING' }).currentStreak, null)
})

test('오늘 이후 날짜는 기록한 날·연속에서 뺀다', () => {
  const r = run(['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'])
  assert.equal(r.recordedDays, 2)
  assert.equal(r.longestStreak, 2)
  assert.equal(r.currentStreak, 2)
  assert.equal(r.futureCount, 2)
  assert.equal(r.recordedCounts.has(dayNumber('2026-12-04')), false)
  assert.equal(r.futureCounts.get(dayNumber('2026-12-04')), 1)
})

test('기간 밖·형식이 틀린 날짜는 뺀다', () => {
  const r = run(['2026-11-24', '2026-12-21', '', 'abc', '2026-11-25'])
  assert.equal(r.recordedDays, 1)
})

test('끝난 챌린지: 오늘이 종료일 뒤여도 기간 안 날짜는 모두 센다', () => {
  const r = run(['2026-11-26', '2026-11-27', '2026-11-28'], {
    period: 'ENDED',
    startDate: '2026-11-25',
    endDate: '2026-11-30',
  })
  assert.equal(r.recordedDays, 3)
  assert.equal(r.longestStreak, 3)
})

test('시작 전이면 모든 날짜가 오늘 이후라 0일', () => {
  const r = run(['2026-12-22'], {
    period: 'UPCOMING',
    startDate: '2026-12-21',
    endDate: '2027-01-10',
  })
  assert.equal(r.recordedDays, 0)
  assert.equal(r.futureCount, 1)
})

test('배지: 목표 달성 판정과 남은 횟수', () => {
  const reached = run([], { achieved: 3, targetCount: 3 })
  assert.deepEqual(reached.badges[0], { key: 'goal', label: '목표 달성', earned: true, hint: '' })
  const notYet = run([], { achieved: 2, targetCount: 3 })
  assert.equal(notYet.badges[0].earned, false)
  assert.equal(notYet.badges[0].hint, '목표까지 1회 남았어요')
  assert.equal(goalReached(0, 0), false)
  assert.equal(goalReached(5, 0), false)
})

test('배지: 같은 날 5건 인증해도 목표 달성은 켜지고 기록한 날은 1일', () => {
  const r = run(Array(5).fill('2026-12-01'), { achieved: 5, targetCount: 5 })
  assert.equal(r.badges[0].earned, true)
  assert.equal(r.recordedDays, 1)
})

test('배지: 연속 3일·7일 획득과 미획득 안내', () => {
  const three = run(['2026-11-26', '2026-11-27', '2026-11-28'])
  assert.deepEqual(
    three.badges.map((b) => [b.key, b.earned]),
    [
      ['goal', false],
      ['streak3', true],
      ['streak7', false],
    ],
  )
  assert.equal(three.badges[2].hint, '최장 3일')
  const seven = run(Array.from({ length: 7 }, (_, i) => dateOf(dayNumber('2026-11-25') + i)))
  assert.equal(seven.badges[2].earned, true)
})

test('배지: 기간이 그 일수보다 짧으면 연속 배지를 숨긴다', () => {
  const short = run([], { startDate: '2026-12-01', endDate: '2026-12-05' })
  assert.deepEqual(
    short.badges.map((b) => b.key),
    ['goal', 'streak3'],
  )
  const tiny = run([], { startDate: '2026-12-01', endDate: '2026-12-02' })
  assert.deepEqual(
    tiny.badges.map((b) => b.key),
    ['goal'],
  )
  const exactly = run([], { startDate: '2026-12-01', endDate: '2026-12-07' })
  assert.deepEqual(
    exactly.badges.map((b) => b.key),
    ['goal', 'streak3', 'streak7'],
  )
})

test('달력: 월요일 시작 7열, 기간 밖 칸은 null, 오늘·미래 표시', () => {
  const r = run(['2026-12-02', '2026-12-05'])
  const weeks = buildCalendar({
    startDate: base.startDate,
    endDate: base.endDate,
    today: base.today,
    recordedCounts: r.recordedCounts,
    futureCounts: r.futureCounts,
  })
  // 2026-11-25 는 수요일 → 첫 줄 앞 2칸(월·화)이 비어 있다.
  assert.equal(weeks[0].length, 7)
  assert.equal(weeks[0][0], null)
  assert.equal(weeks[0][1], null)
  assert.equal(weeks[0][2].date, '2026-11-25')
  // 2026-12-20 은 일요일이라 마지막 줄이 꽉 찬다.
  assert.equal(weeks.at(-1)[6].date, '2026-12-20')
  const cells = weeks.flat().filter(Boolean)
  assert.equal(cells.length, 26)
  assert.equal(cells.find((c) => c.date === '2026-12-03').isToday, true)
  assert.equal(cells.find((c) => c.date === '2026-12-02').recorded, 1)
  const future = cells.find((c) => c.date === '2026-12-05')
  assert.equal(future.isFuture, true)
  assert.equal(future.recorded, 0)
  assert.equal(future.future, 1)
  assert.deepEqual(buildCalendar({ startDate: '2026-12-05', endDate: '2026-12-01' }), [])
})

test('한 달 달력: 월요일 시작, 그 달만 담고 기간 밖 날짜는 기록 칸이 없다', () => {
  const weeks = buildCalendar({
    startDate: '2026-11-25',
    endDate: '2027-01-31',
    today: '2026-12-03',
    recordedCounts: new Map([[dayNumber('2026-12-01'), 2]]),
  })
  assert.deepEqual(calendarMonths(weeks), { first: '2026-11', last: '2027-01' })

  const december = monthRecords(weeks, '2026-12') // 12/1 은 화요일
  assert.equal(december.length, 5)
  assert.ok(december.every((row) => row.length === 7))
  assert.equal(december[0][0], null)
  assert.equal(december[0][1].date, '2026-12-01')
  assert.equal(december[0][1].record.recorded, 2)
  assert.equal(december.flat().filter(Boolean).length, 31)

  const november = monthRecords(weeks, '2026-11').flat().filter(Boolean)
  assert.equal(november.length, 30)
  assert.equal(november.find((c) => c.date === '2026-11-24').record, null)
  assert.equal(november.find((c) => c.date === '2026-11-25').record.recorded, 0)
})

test('한 달 달력: 빈 기간과 잘못된 달', () => {
  assert.equal(calendarMonths([]), null)
  assert.deepEqual(monthRecords([], '2026-13'), [])
  assert.equal(monthRecords([], '2028-02').flat().filter(Boolean).length, 29)
})

test('인증 후보의 마지막 날짜: 종료일과 오늘 중 이른 날(오늘 이후 활동은 뺀다)', () => {
  assert.equal(lastCertifiableDate('2026-12-20', '2026-12-03'), '2026-12-03')
  assert.equal(lastCertifiableDate('2026-11-20', '2026-12-03'), '2026-11-20')
  assert.equal(lastCertifiableDate('2026-12-03', '2026-12-03'), '2026-12-03')
  // 같은 규칙으로 후보를 거른다: 12/03 은 남고 12/04 이후는 빠진다.
  const last = lastCertifiableDate('2026-12-20', '2026-12-03')
  const kept = ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-10'].filter((d) => d <= last)
  assert.deepEqual(kept, ['2026-12-02', '2026-12-03'])
})

test('자정 경계: 서울 날짜가 바뀌는 순간(UTC 15시)부터 다음 날 활동도 인증 후보가 된다', () => {
  const before = seoulToday(new Date('2026-12-03T14:59:00Z'))
  const after = seoulToday(new Date('2026-12-03T15:00:00Z'))
  assert.equal(lastCertifiableDate('2026-12-20', before), '2026-12-03')
  assert.equal(lastCertifiableDate('2026-12-20', after), '2026-12-04')
})

test('S-27 달성도 글자: 목표 전·딱 맞음·초과·목표 0', () => {
  assert.equal(progressLabel(3, 6), '3 / 6')
  assert.equal(progressLabel(0, 6), '0 / 6')
  assert.equal(progressLabel(6, 6), '목표 달성 · 인증 6회')
  assert.equal(progressLabel(8, 6), '목표 달성 · 인증 8회')
  assert.equal(progressLabel(0, 0), '0 / 0')
  assert.equal(progressLabel(5, 0), '5 / 0')
  assert.equal(progressValueText(3, 6), '인증 3건, 목표 6건')
  assert.equal(progressValueText(6, 6), '목표 달성, 인증 6건')
  assert.equal(progressValueText(8, 6), '목표 달성, 인증 8건')
  assert.equal(progressValueText(0, 0), '인증 0건, 목표 0건')
})
