import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { FEATURES, requestKey } from '../src/api/coverLetter.ts'
import {
  canResume,
  coverKeySalt,
  helperRequestKey,
  isResponseLost,
  newRequestKey,
  pickRequestKey,
  stoppedWaitingAfter,
} from '../src/utils/aiRequestKey.ts'

// useAiJob.ts 는 '@/' 별칭·vue·axios 때문에 node 에서 못 불러온다. 결정 로직은 utils/aiRequestKey.ts 에 있고,
// 연결은 소스 문자열로 고정한다(review-round4.test.mjs 와 같은 방식).
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

const remembered = { feature: 'BRIEFING', payload: { snapshotId: 7 }, idempotencyKey: 'key-first' }

test('중단한 뒤 다시 시도는 새 키를 만들지 않고, 작업 id 를 알면 그 작업을 다시 실행한다', () => {
  assert.equal(canResume(remembered, 'idle', true), true)
  const src = read('../src/composables/useAiJob.ts')
  const resume = src.slice(src.indexOf('async function resume'), src.indexOf('function discard'))
  assert.match(resume, /const id = await stopping/) // 중단 요청이 끝난 뒤에 다시 시도한다
  assert.match(resume, /if \(id === null\) \{\s+await submit\(\)/) // submit 은 lastRequest 의 키를 그대로 보낸다
  assert.match(resume, /await runAgain\(id, token\)/)
  assert.doesNotMatch(resume, /newRequestKey|randomUUID|pickRequestKey/)
  assert.match(src, /async function runAgain[\s\S]*?\/ai-jobs\/\$\{id\}\/retry/)
})

test('기억한 요청이 없으면(새로고침 뒤) 다시 시도는 아무것도 하지 않고 false 다', () => {
  assert.equal(canResume(null, 'idle', true), false)
  // 중단하지 않았거나(처음부터 idle) 진행 중·완료 상태에서도 다시 보내지 않는다
  assert.equal(canResume(remembered, 'idle', false), false)
  for (const status of ['pending', 'running', 'succeeded', 'failed', 'timeout']) {
    assert.equal(canResume(remembered, status, true), false)
  }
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

test('stoppedWaiting 은 요청이 가는 중에 중단했을 때만 true 이고 start·resume 이 지운다', () => {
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

test('중단·다시 시도 화면 연결: AiStatus 의 resume 이벤트가 모든 cancelable 화면에서 resume 을 부른다', () => {
  const status = read('../src/components/ai/AiStatus.vue')
  assert.match(status, /resumable\?: boolean/)
  assert.match(status, /\(e: 'resume'\): void/)
  assert.match(status, /중단했어요\./)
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

test('접수 응답이 오기 전에 중단해도 POST 를 끊지 않고 받은 id 로 서버에 중단을 보낸다', () => {
  const src = read('../src/composables/useAiJob.ts')
  const cancel = src.slice(src.indexOf('function cancel'), src.indexOf('async function resume'))
  assert.match(cancel, /if \(stopped && sent\) controller = new AbortController\(\)/)
  assert.match(cancel, /const outcome = await sent/)
  assert.match(cancel, /typeof outcome === 'number' \? outcome : acceptedId/)
  // 화면 대상이 바뀌어 버릴 때(discard)는 서버 작업을 멈추지 않는다
  assert.doesNotMatch(src.slice(src.indexOf('function discard')), /stopOnServer|cancel\(\)/)
})

test('응답을 잃은 요청만 접수 여부를 모르는 것으로 본다', () => {
  for (const status of [0, undefined, 500, 502, 504]) assert.equal(isResponseLost(status), true)
  for (const status of [400, 409, 429, 503]) assert.equal(isResponseLost(status), false)
})

test('접수 응답을 잃고 중단하면 같은 키로 id 를 찾아 중단하고, 남은 횟수를 다시 읽는다', () => {
  const src = read('../src/composables/useAiJob.ts')
  const stop = src.slice(
    src.indexOf('async function stopOnServer'),
    src.indexOf('async function resume'),
  )
  assert.match(stop, /outcome === 'lost' && request\)\s+id = \(await sendRequest\(request/)
  assert.match(stop, /\/cancel`[\s\S]*refreshAiQuota\(\)/)
  const again = src.slice(src.indexOf('async function runAgain'), src.indexOf('function poll'))
  assert.match(again, /!isResponseLost\(apiError\.status\)/) // 다시 실행의 응답을 잃으면 실패로 끝내지 않고 상태를 읽는다
})

test('실험 제안은 직무가 바뀌면 기억한 요청을 버려 이전 직무의 제안을 다시 보내지 않는다', () => {
  const src = read('../src/features/experiment/composables/useExperimentProposals.ts')
  assert.match(src, /watch\(jobRoleId, \(\) => ai\.discard\(\)\)/)
})

test('중단이 늦었을 때 mock 도 성공한 작업의 알림만 읽음으로 한다', () => {
  const src = read('../src/api/mock/adapter.js')
  const cancel = src.slice(src.indexOf("jobMatch[2] === '/cancel'"))
  assert.match(cancel, /else if \(status === 'SUCCEEDED'\) markMockJobSeen\(job\.id\)/)
})

test('다시 시도의 응답을 잃으면 상태를 읽고, 새 작업을 열면 앞선 POST 를 중단에 쓰지 않는다', () => {
  const src = read('../src/composables/useAiJob.ts')
  const retry = src.slice(src.indexOf('async function retry'), src.indexOf('async function open'))
  assert.match(retry, /isResponseLost\(apiError\.status\)\)\s+return poll\(token\)/)
  const reset = src.slice(src.indexOf('function reset'), src.indexOf('async function start('))
  assert.match(reset, /posting = null/)
  // 중단은 reset 이 비우기 전에 가는 중인 POST 를 먼저 잡아 둔다
  const cancel = src.slice(
    src.indexOf('function cancel'),
    src.indexOf('async function stopOnServer'),
  )
  assert.ok(cancel.indexOf('const sent = posting') < cancel.indexOf('clear()'))
})
