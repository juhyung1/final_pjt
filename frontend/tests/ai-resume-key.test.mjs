import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { FEATURES, requestKey } from '../src/api/coverLetter.ts'
import {
  coverKeySalt,
  helperRequestKey,
  newRequestKey,
  pickRequestKey,
  planResume,
  stoppedWaitingAfter,
} from '../src/utils/aiRequestKey.ts'

// useAiJob.ts 는 '@/' 별칭·vue·axios 때문에 node 에서 못 불러온다. 결정 로직은 utils/aiRequestKey.ts 에 있고,
// 연결은 소스 문자열로 고정한다(review-round4.test.mjs 와 같은 방식).
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

const remembered = { feature: 'BRIEFING', payload: { snapshotId: 7 }, idempotencyKey: 'key-first' }

test('그만 기다린 뒤 결과 다시 보기는 같은 Idempotency-Key 를 쓰고 새 키를 만들지 않는다', () => {
  // 접수 응답(작업 id)을 못 받고 멈췄으면 같은 요청을 같은 키로 POST 한다
  const plan = planResume(remembered, 'idle', true, null)
  assert.equal(plan.kind, 'post')
  assert.equal(plan.request, remembered)
  assert.equal(plan.request.idempotencyKey, 'key-first')
  const src = read('../src/composables/useAiJob.ts')
  const resume = src.slice(src.indexOf('async function resume'), src.indexOf('function discard'))
  assert.match(resume, /planResume\(lastRequest/)
  assert.match(resume, /plan\.kind === 'post'/)
  assert.match(resume, /await submit\(\)/) // submit 은 lastRequest 의 키를 그대로 보낸다
  assert.doesNotMatch(resume, /newRequestKey|randomUUID|pickRequestKey/)
})

test('기억한 요청이 없으면(새로고침 뒤) 결과 다시 보기는 아무것도 하지 않고 false 다', () => {
  assert.equal(planResume(null, 'idle', true, null), null)
  assert.equal(planResume(null, 'idle', true, 5), null)
  // 그만 기다리지 않았거나(처음부터 idle) 진행 중·완료 상태에서도 다시 보내지 않는다
  assert.equal(planResume(remembered, 'idle', false, 5), null)
  for (const status of ['pending', 'running', 'succeeded', 'failed', 'timeout']) {
    assert.equal(planResume(remembered, status, true, 5), null)
  }
  const src = read('../src/composables/useAiJob.ts')
  assert.match(src, /planResume\(lastRequest, status\.value, stoppedWaiting\.value, stoppedJobId\)/)
  assert.match(src, /if \(plan === null\) return false/)
})

test('다시 만들기와 새 요청은 새 키를 만든다', () => {
  assert.notEqual(newRequestKey(), newRequestKey())
  assert.equal(pickRequestKey('briefing-3'), 'briefing-3') // 화면이 준 고정 키는 그대로
  assert.notEqual(pickRequestKey(), pickRequestKey())

  // 자소서: 첫 요청 키는 입력이 같으면 같고, 다시 만들기는 시각을 붙여 달라진다
  const body = [{ question: '지원 동기', limit: 1000, text: '' }]
  const first = requestKey(FEATURES.draft, 5, body, coverKeySalt([], false, 1000))
  assert.equal(first, requestKey(FEATURES.draft, 5, body, coverKeySalt([], false, 2000)))
  const regenerated = requestKey(FEATURES.draft, 5, body, coverKeySalt([], true, 1000))
  assert.notEqual(regenerated, first)
  assert.notEqual(regenerated, requestKey(FEATURES.draft, 5, body, coverKeySalt([], true, 2000)))
  // 뺀 경험이 다르면 다른 요청이다
  assert.notEqual(first, requestKey(FEATURES.draft, 5, body, coverKeySalt([3], false, 1000)))

  // 공고 도우미: 첫 요청은 공고마다 고정, 다시 받기는 새 키
  assert.equal(helperRequestKey(9, false, 1000), 'posting-helper-9')
  assert.equal(helperRequestKey(9, false, 1000), helperRequestKey(9, false, 2000))
  assert.notEqual(helperRequestKey(9, true, 1000), helperRequestKey(9, false, 1000))
  assert.notEqual(helperRequestKey(9, true, 1000), helperRequestKey(9, true, 2000))
})

test('start 와 retry 의 키 선택: start 는 pickRequestKey, open·startExtract 는 새 키', () => {
  const src = read('../src/composables/useAiJob.ts')
  assert.match(src, /idempotencyKey: pickRequestKey\(options\.idempotencyKey\)/)
  assert.equal((src.match(/idempotencyKey: newRequestKey\(\)/g) ?? []).length, 2)
  assert.doesNotMatch(src, /crypto\.randomUUID/)
})

test('stoppedWaiting 은 요청이 가는 중에 그만 기다렸을 때만 true 이고 start·resume 이 지운다', () => {
  for (const status of ['pending', 'running']) {
    assert.equal(stoppedWaitingAfter('cancel', status), true)
  }
  // 요청한 적 없거나(idle) 이미 끝난 뒤의 cancel(결과 버리기)은 멈춘 상태가 아니다
  for (const status of ['idle', 'succeeded', 'failed', 'timeout']) {
    assert.equal(stoppedWaitingAfter('cancel', status), false)
  }
  for (const event of ['start', 'open', 'retry', 'resume', 'reset']) {
    for (const status of ['idle', 'pending', 'running', 'succeeded', 'failed', 'timeout']) {
      assert.equal(stoppedWaitingAfter(event, status), false)
    }
  }
  const src = read('../src/composables/useAiJob.ts')
  for (const event of ['start', 'open', 'retry', 'resume']) {
    assert.match(src, new RegExp(`stoppedWaitingAfter\\('${event}'`))
  }
  assert.match(src, /stoppedWaitingAfter\('cancel', status\.value\)/)
  assert.match(src, /return \{[^}]*stoppedWaiting[^}]*resume[^}]*discard/s)
})

test('결과 다시 보기 화면 연결: AiStatus 의 resume 이벤트가 모든 cancelable 화면에서 resume 을 부른다', () => {
  const status = read('../src/components/ai/AiStatus.vue')
  assert.match(status, /resumable\?: boolean/)
  assert.match(status, /\(e: 'resume'\): void/)
  assert.match(status, /기다리기를 멈췄어요\. 작업은 서버에서 계속돼요\./)
  assert.match(status, /결과 다시 보기/)
  assert.match(status, /그만 기다리기/)
  assert.match(status, /결과는 완료되면 알림으로 알려 드려요\./)
  assert.doesNotMatch(status.slice(status.indexOf('<template>')), /한도/) // 한도가 줄지 않는 흐름이라 화면 문구에 넣지 않는다

  const direct = [
    ['../src/components/analysis/BriefingCard.vue', 'ai'],
    ['../src/components/posting/PostingAiHelper.vue', 'ai'],
    ['../src/views/record/ExperimentProposalView.vue', 'ai'],
    ['../src/features/experience/components/CompetencyTagEditor.vue', 'ai.job'],
  ]
  for (const [path, name] of direct) {
    const src = read(path)
    assert.ok(src.includes(`:resumable="${name}.stoppedWaiting.value"`), path)
    assert.ok(src.includes(`@resume="${name}.resume`), path)
  }
  const cover = read('../src/views/job/CoverLetterView.vue')
  assert.match(cover, /:resumable="work\.draftJob\.value\.stoppedWaiting\.value"/)
  assert.match(cover, /@resume="work\.draftJob\.value\.resume\(\)"/)
  assert.match(cover, /:resumable="work\.reviewJob\.value\.stoppedWaiting\.value"/)
  assert.match(cover, /@resume="work\.reviewJob\.value\.resume\(\)"/)
  for (const path of [
    '../src/components/posting/CoverDraftPanel.vue',
    '../src/components/posting/CoverReviewPanel.vue',
  ]) {
    const src = read(path)
    assert.match(src, /\|\| resumable/) // idle 이어도 멈춘 상태면 AiStatus 를 보인다
    assert.match(src, /@resume="\$emit\('resume'\)"/)
  }
})

test('화면 대상이 바뀌어 이전 요청을 버릴 때는 cancel 대신 discard 를 쓴다', () => {
  assert.match(read('../src/components/analysis/BriefingCard.vue'), /ai\.discard\(\)/)
  const composables = [
    '../src/features/posting/composables/usePostingHelper.ts',
    '../src/features/posting/composables/useCoverQuestions.ts',
    '../src/features/experiment/composables/useExperimentProposals.ts',
    '../src/features/experiment/composables/useExperimentRetro.ts',
    '../src/features/experience/composables/useAiCompetencySuggestions.ts',
  ]
  for (const path of composables) {
    const src = read(path)
    assert.match(src, /\.discard\(\)/, path)
    assert.doesNotMatch(src, /\.cancel\(\)/, path)
  }
})

test('알림으로 연 작업을 그만 기다린 뒤 결과 다시 보기는 POST 가 아니라 작업 id 로 GET 하는 경로다', () => {
  // open() 이 만든 요청은 본문이 불완전하고 키도 서버가 모르는 랜덤 키라 POST 하면 안 된다
  const opened = { feature: 'POSTING_HELPER', payload: { postingId: 3 }, idempotencyKey: 'random-from-open' }
  assert.deepEqual(planResume(opened, 'idle', true, 41), { kind: 'get', jobId: 41 })
  const src = read('../src/composables/useAiJob.ts')
  // cancel 은 jobId 를 비우기 전에 기억하고, 멈춘 상태일 때만 남긴다
  assert.match(src, /const acceptedId = jobId\.value/)
  assert.match(src, /stoppedJobId = stopped \? acceptedId : null/)
  // resume 의 GET 경로는 http.get 으로 읽고 끝나지 않았으면 poll 로 잇는다
  const resume = src.slice(src.indexOf('async function resume'), src.indexOf('function discard'))
  assert.match(resume, /http\.get<AiJobResponse<TResult>>\(`\/ai-jobs\/\$\{plan\.jobId\}`/)
  assert.match(resume, /if \(!isFinished\(\)\) poll\(token\)/)
  // start·startExtract·open·retry·resume·discard 는 기억한 id 를 지운다
  assert.equal((src.match(/stoppedJobId = null/g) ?? []).length >= 6, true)
})

test('작업 id 를 모르고 멈췄으면(접수 응답 전) 결과 다시 보기는 같은 키로 POST 한다', () => {
  const plan = planResume(remembered, 'idle', true, null)
  assert.deepEqual(plan, { kind: 'post', request: remembered })
})

test('실험 제안은 직무가 바뀌면 기억한 요청을 버려 이전 직무의 제안을 다시 보내지 않는다', () => {
  const src = read('../src/features/experiment/composables/useExperimentProposals.ts')
  assert.match(src, /watch\(jobRoleId, \(\) => ai\.discard\(\)\)/)
})
