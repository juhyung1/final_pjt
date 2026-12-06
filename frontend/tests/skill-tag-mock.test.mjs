import assert from 'node:assert/strict'
import test from 'node:test'
import {
  checkSkillTagRequest,
  handleSkillTagRequest,
  registerSkillTagJob,
} from '../src/api/mock/skillTags.js'

const competencies = [1, 2, 3, 4, 5].map((id) => ({ id, displayName: `역량${id}` }))
// mock 상태가 모듈에 있어서 테스트마다 다른 경험 id 를 쓴다.
const makeData = (id) => ({
  competencies,
  experiences: [
    { id, title: '기록', task: '역량3 을 써서 일했다', revision: 1, competencies: [{ competencyId: 1, level: 2 }] },
  ],
})
const call = (data, method, url, body) =>
  handleSkillTagRequest({ method, url, body, loggedIn: true, data })

test('요청 검사: experienceId 없음 400, 없는 경험 404', () => {
  const data = makeData(10)
  assert.equal(checkSkillTagRequest(undefined, data).data.code, 'EXPERIENCE_REQUIRED')
  assert.equal(checkSkillTagRequest(99, data).status, 404)
  assert.equal(checkSkillTagRequest(10, data), null)
})

test('추천을 받은 적이 없으면 jobId null·빈 목록, 비로그인 401, 다른 경로는 null', () => {
  const data = makeData(20)
  assert.deepEqual(call(data, 'get', '/experiences/20/skill-tags').data, {
    experienceRevision: 1,
    jobId: null,
    stale: false,
    items: [],
  })
  assert.equal(
    handleSkillTagRequest({ method: 'get', url: '/experiences/20/skill-tags', loggedIn: false, data }).status,
    401,
  )
  assert.equal(call(data, 'get', '/experiences/20'), null)
})

test('작업을 접수하면 이미 붙인 역량을 뺀 PENDING 3개를 주고 글에 나온 역량이 먼저다', () => {
  const data = makeData(30)
  registerSkillTagJob(30, 30, data)
  const { data: res } = call(data, 'get', '/experiences/30/skill-tags')
  assert.equal(res.jobId, 30)
  assert.deepEqual(
    res.items.map((i) => i.competencyId),
    [3, 2, 4],
  )
  assert.ok(res.items.every((i) => i.decision === 'PENDING' && [1, 2].includes(i.suggestedLevel)))
})

test('수락하면 경험에 태그가 붙고 같은 추천은 다시 정할 수 없다', () => {
  const data = makeData(40)
  registerSkillTagJob(40, 40, data)
  const [first, second] = call(data, 'get', '/experiences/40/skill-tags').data.items
  const accepted = call(data, 'patch', `/experiences/40/skill-tags/${first.id}`, { decision: 'ACCEPTED', level: 1 })
  assert.equal(accepted.data.decision, 'ACCEPTED')
  assert.deepEqual(data.experiences[0].competencies.at(-1), { competencyId: 3, level: 1 })
  assert.equal(data.experiences[0].revision, 1)
  assert.equal(
    call(data, 'patch', `/experiences/40/skill-tags/${first.id}`, { decision: 'REJECTED' }).data.code,
    'SUGGESTION_ALREADY_DECIDED',
  )
  call(data, 'patch', `/experiences/40/skill-tags/${second.id}`, { decision: 'REJECTED' })
  assert.equal(data.experiences[0].competencies.length, 2)
})

test('잘못된 값은 400, 없는 추천은 404', () => {
  const data = makeData(50)
  registerSkillTagJob(50, 50, data)
  const id = call(data, 'get', '/experiences/50/skill-tags').data.items[0].id
  assert.equal(call(data, 'patch', `/experiences/50/skill-tags/${id}`, { decision: 'X' }).data.code, 'INVALID_DECISION')
  assert.equal(
    call(data, 'patch', `/experiences/50/skill-tags/${id}`, { decision: 'ACCEPTED', level: 3 }).data.code,
    'INVALID_LEVEL',
  )
  assert.equal(call(data, 'patch', '/experiences/50/skill-tags/9999', { decision: 'ACCEPTED' }).status, 404)
})

test('추천을 받은 뒤 경험이 고쳐지면 stale 이고 수락은 409 SUGGESTION_STALE', () => {
  const data = makeData(60)
  registerSkillTagJob(60, 60, data)
  data.experiences[0].revision = 2
  const res = call(data, 'get', '/experiences/60/skill-tags').data
  assert.equal(res.stale, true)
  const failed = call(data, 'patch', `/experiences/60/skill-tags/${res.items[0].id}`, { decision: 'ACCEPTED' })
  assert.equal(failed.status, 409)
  assert.equal(failed.data.code, 'SUGGESTION_STALE')
})

test('새 작업을 받으면 가장 최근 작업의 추천만 준다', () => {
  const data = makeData(70)
  registerSkillTagJob(70, 70, data)
  registerSkillTagJob(71, 70, data)
  assert.equal(call(data, 'get', '/experiences/70/skill-tags').data.jobId, 71)
})
