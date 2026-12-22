import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createApplicationStore } from '../src/api/mock/applicationStore.js'
import { createScheduleStore } from '../src/api/mock/scheduleStore.js'
import { normalizeApplication } from '../src/api/applicationRules.ts'
import {
  liveInfoFacts,
  liveProcessSections,
  liveRequirementSections,
} from '../src/features/posting/liveDetail.ts'

// 12/22 실시간 공공기관 공고 상세를 등록 공고와 같게: 지원 요건 탭, 지원 현황(live_application), 면접 일정.
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

const ME = 2
const OTHER = 3
const LIVE = 900001

/** listed 를 비우면 그 공고가 채용 목록에서 빠진 것처럼 된다. */
function makeStore() {
  let tick = 0
  const listed = new Map([
    [
      LIVE,
      {
        title: '전산직 채용',
        company: '예시기관',
        expiresAt: '2099-12-31',
        snapshot: { id: LIVE },
      },
    ],
  ])
  const store = createApplicationStore({
    findPosting: (id) => (id === 1 ? { title: '백엔드 신입', company: '회사 A' } : null),
    findLive: (id) => listed.get(id) ?? null,
    today: () => '2026-12-22',
    now: () => `2026-12-22T10:00:${String(tick++).padStart(2, '0')}`,
  })
  const call = (userId, method, url, body = {}, params = {}) =>
    store.handle({ method, url, body, params, userId })
  const live = (userId, method, body) =>
    call(userId, method, `/postings/live/${LIVE}/application`, body)
  const list = (userId, params) => call(userId, 'get', '/applications', {}, params)
  return { store, listed, call, live, list }
}

test('실시간 공고는 처음 저장할 때 복사해 두고, 목록에서 빠져도 읽고 바꾸고 지운다', () => {
  const { store, listed, live } = makeStore()
  assert.equal(live(ME, 'get').data.code, 'APPLICATION_NOT_FOUND')
  const created = live(ME, 'put', { status: 'PLANNED', memo: ' 서류 ' })
  assert.equal(created.status, 201)
  assert.equal(created.data.postingId, null)
  assert.equal(created.data.livePostingId, LIVE)
  assert.equal(created.data.title, '전산직 채용')
  assert.equal(created.data.memo, '서류')
  assert.deepEqual(store.liveCopy(ME, LIVE).snapshot, { id: LIVE })

  listed.clear()
  assert.equal(live(ME, 'get').data.title, '전산직 채용')
  assert.equal(live(ME, 'put', { status: 'APPLIED', appliedAt: '2026-12-22' }).status, 200)
  assert.equal(live(ME, 'delete').status, 204)
  assert.equal(live(ME, 'delete').status, 204)
  // 지운 뒤에는 복사할 곳이 없어 다시 남길 수 없다
  const again = live(ME, 'put', { status: 'APPLIED' })
  assert.equal(again.status, 404)
  assert.equal(again.data.code, 'LIVE_POSTING_NOT_FOUND')
})

test('실시간 지원 상태는 값 검사가 공고 확인보다 먼저이고, 남의 것은 보이지 않는다', () => {
  const { listed, live, list } = makeStore()
  listed.clear()
  assert.equal(live(ME, 'put', { status: 'HIRED' }).data.code, 'INVALID_STATUS')
  assert.equal(live(ME, 'put', { status: 'APPLIED' }).data.code, 'LIVE_POSTING_NOT_FOUND')
  assert.equal(live(null, 'get').status, 401)

  const other = makeStore()
  other.live(ME, 'put', { status: 'APPLIED', memo: '내 것' })
  assert.equal(other.live(OTHER, 'get').status, 404)
  other.live(OTHER, 'delete')
  assert.equal(other.live(ME, 'get').status, 200)
  assert.equal(other.list(OTHER, { includeLive: true }).data.totalElements, 0)
  assert.equal(list(ME).status, 200)
})

test('목록은 includeLive 를 줄 때만 실시간 공고를 섞고, 거르기·쪽 나누기는 섞은 목록에 한다', () => {
  const { call, live, list } = makeStore()
  call(ME, 'put', '/postings/1/application', { status: 'APPLIED' })
  live(ME, 'put', { status: 'APPLIED' })

  const plain = list(ME).data
  assert.equal(plain.totalElements, 1)
  assert.equal('livePostingId' in plain.content[0], false)

  const merged = list(ME, { includeLive: true }).data
  assert.equal(merged.totalElements, 2)
  assert.deepEqual(
    merged.content.map((i) => [i.postingId, i.livePostingId ?? null]),
    [
      [null, LIVE],
      [1, null],
    ],
  )
  const second = list(ME, { includeLive: 'true', size: 1, page: 1 }).data
  assert.equal(second.totalElements, 2)
  assert.equal(second.content[0].postingId, 1)
  assert.equal(list(ME, { includeLive: true, status: 'OFFER' }).data.totalElements, 0)
})

test('화면 모양: 실시간 항목은 postingId 가 null 이고 livePostingId 가 있다', () => {
  const live = normalizeApplication({ id: 1, postingId: null, livePostingId: LIVE })
  assert.equal(live.postingId, null)
  assert.equal(live.livePostingId, LIVE)
  const posted = normalizeApplication({ id: 1, postingId: 7 })
  assert.equal(posted.postingId, 7)
  assert.equal('livePostingId' in posted, false)
})

test('mock 일정: 실시간 공고 면접 일정은 내가 저장했거나 지원 상태를 남긴 공고에만 만든다', () => {
  const store = createScheduleStore({
    findPosting: (id) => ({ id, title: '등록 공고' }),
    ownsLivePosting: (userId, id) => userId === ME && id === LIVE,
  })
  const create = (userId, extra) =>
    store.handle({
      method: 'post',
      url: '/schedules',
      userId,
      body: { type: 'INTERVIEW', title: '면접', scheduleDate: '2026-12-24', ...extra },
    })
  const created = create(ME, { postingId: null, livePostingId: LIVE })
  assert.equal(created.status, 201)
  assert.equal(created.data.livePostingId, LIVE)
  assert.equal(created.data.postingId, null)
  assert.equal(create(OTHER, { livePostingId: LIVE }).data.code, 'POSTING_NOT_FOUND')
  assert.equal(create(ME, { postingId: 1, livePostingId: LIVE }).data.code, 'VALIDATION_FAILED')
  assert.equal(create(ME, { livePostingId: 0 }).data.code, 'VALIDATION_FAILED')
  // 마감 일정을 빼는 동작은 면접 일정을 지우지 않는다
  store.removeLiveDeadline(ME, LIVE)
  const patched = store.handle({
    method: 'patch',
    url: `/schedules/${created.data.id}`,
    userId: ME,
    body: { type: 'INTERVIEW', title: '2차 면접', scheduleDate: '2026-12-28' },
  })
  assert.equal(patched.data.livePostingId, LIVE)
})

const posting = (over = {}) => ({
  id: LIVE,
  institution: '한국기관',
  hireTypes: ['정규직'],
  recruitType: '신입',
  regions: ['서울'],
  startDate: null,
  endDate: null,
  qualification: '자격',
  preference: '우대',
  preferenceCondition: '',
  process: '서류 → 면접',
  disqualification: '결격',
  education: '학력무관',
  headcount: null,
  fields: [],
  substitute: false,
  ...over,
})

test('두 탭은 같은 내용을 두 번 보여 주지 않고, 빈 항목은 만들지 않는다', () => {
  assert.deepEqual(
    liveRequirementSections(posting()).map((s) => s.title),
    ['학력', '지원 자격', '우대 사항', '결격 사유'],
  )
  assert.deepEqual(
    liveProcessSections(posting()).map((s) => s.title),
    ['전형 절차'],
  )
  assert.equal(
    liveInfoFacts(posting()).some((f) => f.label === '학력'),
    false,
  )
  const empty = posting({ qualification: '', preference: '', disqualification: '', education: '' })
  assert.deepEqual(liveRequirementSections(empty), [])
})

test('실시간 상세: 등록 공고와 같은 탭 구조이고 AI 도우미 자리는 없다', () => {
  const view = read('../src/views/job/LivePostingDetailView.vue')
  for (const id of ['body', 'requirements', 'manage']) {
    assert.match(view, new RegExp(`id="posting-panel-${id}"`))
    assert.match(view, new RegExp(`aria-labelledby="posting-tab-${id}"`))
  }
  for (const c of [
    'PostingTabBar',
    'LivePostingHeader',
    'LivePostingBody',
    'LivePostingRequirements',
    'MyApplicationPanel',
  ])
    assert.match(view, new RegExp(`<${c}\\b`))
  assert.match(view, /max-lg:contents/)
  assert.match(view, /lg:w-90/)
  assert.match(view, /label: '지원 요건'/)
  assert.doesNotMatch(view, /AiHelper|AI 도우미|준비 중/)
  assert.match(read('../src/components/posting/LiveTextCards.vue'), /<BaseClampText\b/)
  for (const name of ['LiveTextCards', 'LivePostingRequirements', 'LivePostingBody'])
    assert.doesNotMatch(read(`../src/components/posting/${name}.vue`), /v-html/)
  // 지원 현황 목록은 실시간 공고까지 받아 그 상세로 보낸다
  assert.match(
    read('../src/features/posting/composables/useApplicationList.ts'),
    /includeLive: true/,
  )
  const tab = read('../src/components/posting/ApplicationListTab.vue')
  assert.match(tab, /savedPostingRoute\(item\)/)
  assert.match(tab, /savedPostingKey\(item\)/)
})
