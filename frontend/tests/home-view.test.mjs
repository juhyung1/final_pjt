import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { normalizeHome } from '../src/api/homeRules.ts'
import { deadlineTone } from '../src/utils/deadlineTone.ts'
import { dayDiff, upcomingRows } from '../src/features/home/homeView.ts'
import { checkinStreak, homeStreak, timeLabel, weekDays } from '../src/utils/homeDates.ts'

test('홈 시각 글자', () => {
  assert.equal(timeLabel('19:30'), '오후 7:30')
  assert.equal(timeLabel('00:05'), '오전 12:05')
  assert.equal(timeLabel(''), '')
})

test('이번 주는 일요일부터 7일이고 체크아웃한 날과 오늘이 표시된다', () => {
  const week = weekDays('2026-12-14', ['2026-12-13', '2026-12-14', '2026-12-01'])
  assert.deepEqual(
    week.map((d) => d.label),
    ['일', '월', '화', '수', '목', '금', '토'],
  )
  assert.deepEqual(
    week.map((d) => d.checked),
    [true, true, false, false, false, false, false],
  )
  assert.equal(week.find((d) => d.isToday).label, '월')
})

test('연속 기록은 오늘(없으면 어제)부터 이어진 날 수다', () => {
  assert.equal(checkinStreak('2026-12-14', ['2026-12-14', '2026-12-13', '2026-12-12']), 3)
  assert.equal(checkinStreak('2026-12-14', ['2026-12-13', '2026-12-12']), 2)
  assert.equal(checkinStreak('2026-12-14', ['2026-12-12']), 0)
  assert.equal(checkinStreak('2026-12-14', []), 0)
})

test('다가오는 일정은 같은 날을 묶고 맨 앞에 남은 날을 D-n 으로 보여 준다', () => {
  const item = (id, type, scheduleDate, scheduleTime, title, postingId = null) => ({
    id,
    type,
    title,
    scheduleDate,
    scheduleTime,
    memo: '',
    postingId,
    postingTitle: '',
  })
  const rows = upcomingRows(
    [
      item(1, 'ETC', '2026-12-17', '19:30', 'API 계약 구현 실험'),
      item(2, 'DEADLINE', '2026-12-21', '', '모노랩 마감', 7),
      item(3, 'ETC', '2026-12-24', '10:00', '테스트 자동화'),
      item(4, 'ETC', '2026-12-24', '11:00', '리팩터링'),
      item(5, 'ETC', '2026-12-10', '', '지난 일정'),
    ],
    '2026-12-14',
  )
  assert.deepEqual(
    rows.map((r) => [r.dday, r.tone, r.date, r.title, r.sub]),
    [
      ['D-3', 'primary', '12/17 (목)', 'API 계약 구현 실험', '오후 7:30'],
      ['D-7', 'neutral', '12/21 (월)', '모노랩 마감', '스크랩한 공고'],
      ['D-10', 'neutral', '12/24 (목)', '일정 2개', '테스트 자동화 외 1개'],
    ],
  )
  assert.equal(dayDiff('2026-12-14', '2026-12-21'), 7)
})

test('홈 응답: 새 맞춤 공고 안내와 강점 작업, 실험 단계 값을 읽는다', () => {
  const home = normalizeHome({
    notices: [
      { code: 'NEW_MATCHED_POSTINGS', count: 2, items: ['백엔드 · 파인워크', 'QA · 브릿지'] },
    ],
    strengthTags: ['직접 구현', ' ', '결과 검증'],
    retroExperiments: [
      {
        id: 1,
        task: 'API',
        status: 'IN_PROGRESS',
        stepsDone: 2,
        stepsTotal: 4,
        nextAt: '2026-12-14T19:30:00',
      },
    ],
  })
  assert.equal(home.matchedCount, 2)
  assert.equal(home.notices[0].text, '새 맞춤 공고 2건이 도착했어요')
  assert.equal(home.notices[0].detail, '백엔드 · 파인워크, QA · 브릿지')
  assert.deepEqual(home.strengthTags, ['직접 구현', '결과 검증'])
  assert.equal(home.retroExperiments[0].stepsTotal, 4)
})

test('서버가 새 필드를 안 주면 비어 있고, 건수 0인 맞춤 공고 안내는 뺀다', () => {
  const home = normalizeHome({ notices: [{ code: 'NEW_MATCHED_POSTINGS', count: 0 }] })
  assert.deepEqual(home.notices, [])
  assert.equal(home.matchedCount, 0)
  assert.deepEqual(home.strengthTags, [])
  assert.equal(
    normalizeHome({ ongoingExperiments: [{ id: 3, task: 't' }] }).ongoingExperiments[0].stepsDone,
    null,
  )
})

test('홈 관심 공고: 지원 상태와 메모를 읽고, 없거나 모르는 값은 null 로 둔다', () => {
  const { savedPostings } = normalizeHome({
    savedPostings: [
      {
        postingId: 1,
        title: 'a',
        applicationStatus: 'APPLIED',
        applicationMemo: '  서류 제출 완료  ',
      },
      { postingId: 2, title: 'b', applicationStatus: 'INTERVIEW', applicationMemo: null },
      { postingId: 3, title: 'c', applicationStatus: null, applicationMemo: null },
      { postingId: 4, title: 'd', applicationStatus: 'SOMETHING_NEW', applicationMemo: '   ' },
      { postingId: 5, title: 'e' },
    ],
  })
  assert.equal(savedPostings[0].applicationStatus, 'APPLIED')
  assert.equal(savedPostings[0].applicationMemo, '서류 제출 완료')
  assert.equal(savedPostings[1].applicationStatus, 'INTERVIEW')
  assert.equal(savedPostings[1].applicationMemo, null)
  assert.equal(savedPostings[2].applicationStatus, null)
  assert.equal(savedPostings[3].applicationStatus, null)
  assert.equal(savedPostings[3].applicationMemo, null)
  assert.equal(savedPostings[4].applicationStatus, null)
  assert.equal(savedPostings[4].applicationMemo, null)
})

test('홈 관심 공고 카드는 지원 상태 칩과 한 줄 메모를 보여 주고 고치는 곳은 두지 않는다', () => {
  const card = readFileSync(
    new URL('../src/features/home/components/HomePostingsCard.vue', import.meta.url),
    'utf8',
  )
  assert.match(card, /applicationStatusLabel\(item\.applicationStatus\)/)
  assert.match(card, /v-if="item\.applicationStatus"/)
  assert.match(card, /v-if="item\.applicationMemo"/)
  assert.match(card, /truncate/)
  assert.doesNotMatch(card, /백엔드 필요/)
  assert.doesNotMatch(card, /<(textarea|input|select)/)
})

test('홈 mock 은 저장 공고에 지원 상태·메모를 붙이고 없으면 둘 다 null 이다', () => {
  const mock = readFileSync(new URL('../src/api/mock/home.js', import.meta.url), 'utf8')
  assert.match(mock, /applicationStatus: application\?\.status \?\? null/)
  assert.match(mock, /applicationMemo: application\?\.memo\?\.trim\(\) \? application\.memo : null/)
  assert.match(mock, /savedPostings: saved\.map\(/)
})

test('체크아웃 안내는 어느 기록인지 날짜와 제목을 함께 보여 주고, 옛 서버 응답이면 설명 없이 둔다', () => {
  const withTarget = normalizeHome({
    notices: [
      {
        code: 'NEED_CHECKIN',
        experienceId: 8,
        experienceTitle: '주문 테이블 설계',
        experienceDate: '2026-12-20',
      },
    ],
  })
  assert.equal(withTarget.notices[0].detail, '12/20 · 주문 테이블 설계')
  assert.deepEqual(withTarget.notices[0].to, {
    name: 'ExperienceDetail',
    params: { id: '8' },
    query: { checkin: 'new' },
  })
  for (const extra of [{}, { experienceTitle: null, experienceDate: null }]) {
    const old = normalizeHome({ notices: [{ code: 'NEED_CHECKIN', experienceId: 8, ...extra }] })
    assert.equal(old.notices[0].detail, '')
  }
  const band = readFileSync(
    new URL('../src/features/home/components/HomeNoticeBand.vue', import.meta.url),
    'utf8',
  )
  assert.match(band, /'NEED_CHECKIN' \? 'block truncate'/)
  const mock = readFileSync(new URL('../src/api/mock/home.js', import.meta.url), 'utf8')
  assert.match(mock, /experienceTitle: needCheckin\.title/)
  assert.match(mock, /experienceDate: needCheckin\.doneDate/)
})

test('홈 카드의 버튼은 경험 기록 작성 화면으로 간다', () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
  const card = read('../src/features/home/components/HomeCheckinCard.vue')
  assert.match(card, />오늘의 경험 기록</)
  assert.match(card, />한 일과 느낌을 남기면 직무 분석에 반영돼요</)
  assert.match(card, /<BaseButton variant="inverse" :to="recordTo">경험 기록하기 →<\/BaseButton>/)
  assert.equal(card.split('경험 기록하기').length - 1, 1)
  const view = read('../src/views/record/HomeView.vue')
  assert.match(view, /:record-to="\{ name: 'ExperienceNew' \}"/)
  assert.doesNotMatch(view, /checkinTo|checkin: 'new'/)
})

test('체크아웃 안내 문구는 "아직 없어요"로 단정하지 않고, 주간 막대는 기록을 남긴 날 기준임을 알린다', () => {
  const home = normalizeHome({ notices: [{ code: 'NEED_CHECKIN', experienceId: 8 }] })
  assert.match(home.notices[0].text, /체크아웃이 없는 경험이 있어요/)
  assert.doesNotMatch(home.notices[0].text, /체크아웃이 아직 없어요/)
  const card = readFileSync(
    new URL('../src/features/home/components/HomeCheckinCard.vue', import.meta.url),
    'utf8',
  )
  assert.match(card, /기록을 남긴 날 기준으로 표시돼요/)
})

test('홈 주간 막대와 챌린지 후보는 체크아웃을 남긴 날(createdDate)로 세고 남긴 순서로 받아 온다', () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
  const extras = read('../src/features/home/composables/useHomeExtras.ts')
  assert.match(extras, /sort: 'createdAt'/)
  assert.match(extras, /checkinWrittenDate/)
  assert.doesNotMatch(extras, /checkin\.doneDate/)
  const view = read('../src/api/challengeView.ts')
  assert.match(view, /sort: 'createdAt'/)
  assert.match(view, /checkinWrittenDate\(c\)/)
})

test('홈 연속 기록 위젯: 오늘 있음·없음·하루 건너뜀·중복·미래·빈 데이터', () => {
  const T = '2026-12-14'
  assert.deepEqual(homeStreak(T, ['2026-12-14', '2026-12-13', '2026-12-12']), {
    current: 3,
    longest: 3,
  })
  // 오늘 기록이 없으면 어제까지 센다
  assert.deepEqual(homeStreak(T, ['2026-12-13', '2026-12-12']), { current: 2, longest: 2 })
  // 하루 건너뛰면 현재는 끊기고 최장은 이전 구간이 남는다
  assert.deepEqual(homeStreak(T, ['2026-12-14', '2026-12-12', '2026-12-11', '2026-12-10']), {
    current: 1,
    longest: 3,
  })
  // 같은 날 중복은 1일
  assert.deepEqual(homeStreak(T, ['2026-12-14', '2026-12-14', '2026-12-13']), {
    current: 2,
    longest: 2,
  })
  // 미래 날짜는 뺀다
  assert.deepEqual(homeStreak(T, ['2026-12-15', '2026-12-16', '2026-12-14']), {
    current: 1,
    longest: 1,
  })
  // 빈 데이터·형식이 틀린 날짜
  assert.deepEqual(homeStreak(T, []), { current: 0, longest: 0 })
  assert.deepEqual(homeStreak(T, ['bad']), { current: 0, longest: 0 })
})

test('마감 색: 당일·하루 전은 빨강, 5일 전부터 파랑, 그 밖과 지난 날은 중립', () => {
  assert.deepEqual([0, 1].map(deadlineTone), ['danger', 'danger'])
  assert.deepEqual([2, 5].map(deadlineTone), ['primary', 'primary'])
  assert.deepEqual([6, 30, -1].map(deadlineTone), ['neutral', 'neutral', 'neutral'])
})
