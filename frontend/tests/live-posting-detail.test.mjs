import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createScheduleStore } from '../src/api/mock/scheduleStore.js'
import {
  liveFacts,
  livePeriodText,
  liveTextSections,
  tidyText,
} from '../src/features/posting/liveDetail.ts'
import {
  liveChipRemoval,
  liveConditionChips,
  sortLivePostings,
} from '../src/features/posting/liveFilter.ts'
import { savedPostingKey, savedPostingRoute } from '../src/features/posting/savedPosting.ts'

// 12/22 팀 피드백 "실시간 공공기관을 등록 공고와 똑같게": 목록 정렬·달력·조건 칩, 앱 안 상세, 관심 저장과 일정 등록.
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const detail = (over = {}) => ({
  id: 1,
  title: '전산직 채용',
  institution: '한국기관',
  hireTypes: ['정규직', '무기계약직'],
  recruitType: '신입',
  regions: ['서울'],
  startDate: '2026-12-01',
  endDate: '2026-12-15',
  sourceUrl: 'https://example.com',
  scrapped: false,
  qualification: '',
  preference: '',
  preferenceCondition: '',
  process: '',
  disqualification: '',
  education: '',
  headcount: null,
  fields: [],
  substitute: false,
  scrapId: null,
  fromSavedCopy: false,
  fetchedAt: null,
  stale: false,
  ...over,
})

test('정렬: 마감 임박은 받은 순서 그대로, 최신은 공고 시작일이 늦은 것부터이고 시작일이 없으면 뒤다', () => {
  const items = [
    { id: 1, startDate: '2026-12-01' },
    { id: 2, startDate: null },
    { id: 3, startDate: '2026-12-10' },
    { id: 4, startDate: '2026-12-01' },
  ]
  assert.deepEqual(
    sortLivePostings(items, 'deadline').map((p) => p.id),
    [1, 2, 3, 4],
  )
  assert.deepEqual(
    sortLivePostings(items, 'latest').map((p) => p.id),
    [3, 4, 1, 2],
  )
  // 받은 목록의 순서는 바꾸지 않는다
  assert.deepEqual(
    items.map((p) => p.id),
    [1, 2, 3, 4],
  )
})

test('적용한 조건 칩: 검색어·고용 형태·지역·상시채용이고, 칩 하나는 그 조건만 뺀다', () => {
  const conditions = {
    keyword: '데이터',
    hireTypes: ['정규직', '청년인턴'],
    regions: ['서울'],
    alwaysOpen: true,
  }
  assert.deepEqual(
    liveConditionChips(conditions).map((c) => [c.key, c.text]),
    [
      ['keyword', '"데이터"'],
      ['hire:정규직', '정규직'],
      ['hire:청년인턴', '청년인턴'],
      ['region:서울', '서울'],
      ['always', '상시채용'],
    ],
  )
  assert.deepEqual(liveConditionChips({ keyword: '', hireTypes: [], regions: [] }), [])
  assert.deepEqual(liveChipRemoval('keyword', conditions), { keyword: '' })
  assert.deepEqual(liveChipRemoval('hire:정규직', conditions), { hire: ['청년인턴'] })
  assert.deepEqual(liveChipRemoval('region:서울', conditions), { region: [] })
  assert.deepEqual(liveChipRemoval('always', conditions), { always: false })
  assert.equal(liveChipRemoval('unknown', conditions), null)
})

test('상세의 긴 글은 줄바꿈을 살리고 빈 칸은 만들지 않는다', () => {
  assert.equal(
    tidyText('□ 첫 줄 \r\n□ 둘째 줄\r\n\r\n\r\n\r\n□ 셋째 줄\n'),
    '□ 첫 줄\n□ 둘째 줄\n\n□ 셋째 줄',
  )
  assert.deepEqual(liveTextSections(detail()), [])
  const sections = liveTextSections(
    detail({
      qualification: '<b>자격</b>',
      preferenceCondition: '장애인',
      disqualification: '결격',
    }),
  )
  assert.deepEqual(
    sections.map((s) => s.title),
    ['지원 자격', '우대 사항', '결격 사유'],
  )
  // 외부 글은 태그처럼 보여도 글자 그대로 둔다(화면은 v-html 을 쓰지 않는다)
  assert.equal(sections[0].text, '<b>자격</b>')
  assert.equal(sections[1].text, '우대 조건: 장애인')
  assert.doesNotMatch(read('../src/components/posting/LivePostingBody.vue'), /v-html/)
})

test('상세의 채용 정보는 값이 있는 칸만 보여 준다', () => {
  assert.equal(livePeriodText('2026-12-01', '2026-12-15'), '2026-12-01 ~ 2026-12-15')
  assert.equal(livePeriodText(null, '2026-12-15'), '2026-12-15 마감')
  assert.equal(livePeriodText('2026-12-01', null), '2026-12-01부터 상시 채용')
  assert.equal(livePeriodText(null, null), '상시 채용')
  assert.deepEqual(
    liveFacts(detail()).map((f) => f.label),
    ['기관', '접수 기간', '고용 형태', '채용 구분', '근무 지역'],
  )
  const facts = liveFacts(
    detail({ education: '학력무관', headcount: 3, fields: ['정보통신'], substitute: true }),
  )
  assert.deepEqual(Object.fromEntries(facts.map((f) => [f.label, f.value])), {
    기관: '한국기관',
    '접수 기간': '2026-12-01 ~ 2026-12-15',
    '고용 형태': '정규직, 무기계약직',
    '채용 구분': '신입',
    '근무 지역': '서울',
    학력: '학력무관',
    '채용 인원': '3명',
    분야: '정보통신',
    대체인력: '대체인력 채용이에요',
  })
})

test('관심 공고는 종류에 따라 가는 상세와 key 가 다르다(저장 id 가 겹쳐도)', () => {
  assert.deepEqual(savedPostingRoute({ postingId: 3, livePostingId: null }), {
    name: 'PostingDetail',
    params: { id: '3' },
  })
  assert.deepEqual(savedPostingRoute({ postingId: null, livePostingId: 900001 }), {
    name: 'LivePostingDetail',
    params: { id: '900001' },
  })
  assert.notEqual(
    savedPostingKey({ id: 1, livePostingId: null }),
    savedPostingKey({ id: 1, livePostingId: 900001 }),
  )
})

test('실시간 카드는 앱 안 상세로 가고, 상세 라우트가 있다', () => {
  const card = read('../src/components/posting/LivePostingItem.vue')
  assert.match(card, /name: 'LivePostingDetail'/)
  assert.doesNotMatch(card, /target="_blank"/)
  assert.match(card, /v-if="item\.scrapped"/)
  assert.match(read('../src/router/index.ts'), /path: '\/postings\/live\/:id\(\\\\d\+\)'/)
  // 목록 안내 글도 새 동작에 맞춘다
  const filter = read('../src/components/posting/LiveFilterPanel.vue')
  assert.doesNotMatch(filter, /원문이 새/)
  assert.match(filter, /카드를 누르면 상세 내용이 열려요/)
})

test('저장·취소는 종류에 맞는 API 로 간다', () => {
  const view = read('../src/views/job/LivePostingDetailView.vue')
  assert.match(view, /createLiveScrap\(\{ livePostingId: postingId, reason, note \}\)/)
  assert.match(view, /useScrapCancel\(scrap\.scrapId, scrap\.markCancelled, deleteLiveScrap\)/)
  assert.match(view, /자동으로 넣은 마감 일정이 지워져요/)
  const list = read('../src/features/posting/composables/useScrapList.ts')
  assert.match(list, /selected\.value\.livePostingId \? updateLiveScrap : updateScrap/)
  assert.match(list, /selected\.value\.livePostingId \? deleteLiveScrap : deleteScrap/)
  const api = read('../src/api/scraps.ts')
  assert.match(api, /'\/saved-postings'/)
  // 일정 화면의 공고 선택지는 등록 공고만 받는다
  assert.match(
    read('../src/api/schedules.ts'),
    /http\.get<PageResponse<RawScrap>>\('\/scraps', \{ params \}\)/,
  )
})

test('mock 일정: 실시간 공고 저장은 마감 일정을 만들고, 직접 고친 일정은 취소해도 남는다', () => {
  const store = createScheduleStore({ findPosting: () => null })
  const add = (date) =>
    store.addLiveDeadline(1, {
      livePostingId: 900001,
      title: '기관 공고 마감',
      date,
      today: '2026-12-22',
    })
  const month = () =>
    store.handle({
      method: 'get',
      url: '/schedules',
      userId: 1,
      params: { from: '2026-12-01', to: '2026-12-31' },
    }).data.items

  assert.equal(add(null), false)
  assert.equal(add('2026-12-21'), false)
  assert.equal(add('2026-12-25'), true)
  assert.equal(add('2026-12-25'), false)
  assert.equal(month()[0].livePostingId, 900001)
  assert.equal(month()[0].postingId, null)

  store.removeLiveDeadline(1, 900001)
  assert.deepEqual(month(), [])

  assert.equal(add('2026-12-25'), true)
  const [created] = month()
  store.handle({
    method: 'patch',
    url: `/schedules/${created.id}`,
    userId: 1,
    body: { type: 'DEADLINE', title: '내가 고침', scheduleDate: '2026-12-24' },
  })
  store.removeLiveDeadline(1, 900001)
  assert.equal(month()[0].title, '내가 고침')
  assert.equal(month()[0].livePostingId, 900001)
  assert.equal(add('2026-12-25'), false)
})

test('mock 일정: 등록 공고에 다시 연결하면 실시간 공고와의 연결은 풀린다', () => {
  const store = createScheduleStore({ findPosting: (id) => ({ id, title: '등록 공고' }) })
  const live = {
    livePostingId: 900001,
    title: '기관 공고 마감',
    date: '2026-12-25',
    today: '2026-12-22',
  }
  store.addLiveDeadline(1, live)
  const { data } = store.handle({
    method: 'patch',
    url: '/schedules/1',
    userId: 1,
    body: { type: 'DEADLINE', title: '등록 공고 마감', scheduleDate: '2026-12-24', postingId: 7 },
  })
  assert.equal(data.postingId, 7)
  assert.equal('livePostingId' in data, false)
  // 다른 공고의 일정이 됐으므로 실시간 공고의 마감 일정은 새로 만들 수 있다
  assert.equal(store.addLiveDeadline(1, live), true)
})
