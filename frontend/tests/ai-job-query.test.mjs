import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  aiJobIdFromQuery,
  queryWithAiJobId,
  queryWithoutAiJobId,
  shouldOpenAiJob,
} from '../src/utils/aiJobQuery.ts'

test('aiJobIdFromQuery: 숫자 문자열만 작업 id 로 읽는다', () => {
  assert.equal(aiJobIdFromQuery('42'), '42')
  assert.equal(aiJobIdFromQuery(['7', '8']), '7')
  for (const bad of [undefined, null, '', 'abc', '4x', '-1', '1.5', 42, [], [1]]) {
    assert.equal(aiJobIdFromQuery(bad), '')
  }
})

test('queryWithAiJobId: 접수한 작업 id 를 남기되 다른 쿼리는 그대로 둔다', () => {
  assert.deepEqual(queryWithAiJobId({ jobRoleId: '3', tab: 'review' }, 9), {
    jobRoleId: '3',
    tab: 'review',
    aiJobId: '9',
  })
  assert.deepEqual(queryWithAiJobId({ aiJobId: '5' }, 9), { aiJobId: '9' })
})

test('queryWithAiJobId: 이미 같은 값이거나 아직 접수 전이면 주소를 바꾸지 않는다', () => {
  assert.equal(queryWithAiJobId({ aiJobId: '9' }, 9), null)
  assert.equal(queryWithAiJobId({}, null), null)
})

test('queryWithoutAiJobId: aiJobId 만 지운다', () => {
  assert.deepEqual(queryWithoutAiJobId({ aiJobId: '9', jobRoleId: '3' }), { jobRoleId: '3' })
  assert.deepEqual(queryWithoutAiJobId({ jobRoleId: '3' }), { jobRoleId: '3' })
})

test('shouldOpenAiJob: 주소의 작업이 화면이 들고 있는 작업과 다를 때만 연다', () => {
  assert.equal(shouldOpenAiJob('9', null), true) // 새로고침: 아직 아무 작업도 없다
  assert.equal(shouldOpenAiJob('9', 5), true) // 다른 알림 작업으로 바뀜
  assert.equal(shouldOpenAiJob('9', 9), false) // 방금 이 화면이 접수해 주소에 남긴 작업
  assert.equal(shouldOpenAiJob('', null), false)
  assert.equal(shouldOpenAiJob('', 9), false)
})

test('새로고침 복원: 접수 -> 주소에 남김 -> 새로고침하면 그 작업을 열고, 404 면 지운다', () => {
  // 화면 A: 요청을 접수받은 직후
  let query = { jobRoleId: '3' }
  const next = queryWithAiJobId(query, 11)
  assert.deepEqual(next, { jobRoleId: '3', aiJobId: '11' })
  query = next
  // 같은 화면에서는 다시 열지 않는다
  assert.equal(shouldOpenAiJob(aiJobIdFromQuery(query.aiJobId), 11), false)
  // 새로고침: 화면 상태가 비었으니 주소의 작업을 연다
  assert.equal(shouldOpenAiJob(aiJobIdFromQuery(query.aiJobId), null), true)
  // 열기가 404 였으면 aiJobId 만 지우고 처음 상태
  assert.deepEqual(queryWithoutAiJobId(query), { jobRoleId: '3' })
})

// 화면 연결은 소스에서 확인한다(Vue 화면은 node 에서 못 띄운다).
const src = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')

test('실험 제안·회고·공고 도우미·역량 추천이 접수한 작업 id 를 주소에 남기고 주소의 작업을 연다', () => {
  const proposals = src('features/experiment/composables/useExperimentProposals.ts')
  assert.match(proposals, /queryWithAiJobId\(route\.query, id\)/)
  assert.match(proposals, /ai\.open\(/)
  assert.match(proposals, /queryWithoutAiJobId/)
  const retro = src('features/experiment/composables/useExperimentRetro.ts')
  assert.match(retro, /queryWithAiJobId\(route\.query, jobId\)/)
  const helper = src('features/posting/composables/usePostingHelper.ts')
  assert.match(helper, /queryWithAiJobId\(route\.query, id\)/)
  assert.match(helper, /shouldOpenAiJob\(aiJobId\.value, ai\.jobId\.value\)/)
  const skill = src('features/experience/composables/useAiCompetencySuggestions.ts')
  assert.match(skill, /queryWithAiJobId\(route\.query, id\)/)
  assert.match(skill, /job\.open\(/)
})

test('역량 추천은 실패 뒤 다시 시도(같은 작업 id)로 대기에 들어가도 주소에 id 를 다시 남긴다', () => {
  const skill = src('features/experience/composables/useAiCompetencySuggestions.ts')
  // id 만 보면 retry 는 id 가 그대로라 감시가 돌지 않는다. 상태까지 함께 봐야 한다.
  assert.match(skill, /\(\) => \[job\.jobId\.value, job\.status\.value\] as const/)
  assert.match(skill, /if \(!\['pending', 'running'\]\.includes\(status\)\) return/)
})

test('경험 폼은 쿼리만 바뀐 경우(aiJobId 를 지울 때)에는 다시 불러오지 않는다', () => {
  const form = src('features/experience/composables/useExperienceForm.ts')
  // 배열을 돌려주면 쿼리가 바뀔 때마다 새 배열이라 감시가 돌아 폼이 내려갔다 올라오며 AI 추천 상태가 사라진다.
  assert.doesNotMatch(form, /\(\) => \[route\.name, route\.params\.id\]/)
  assert.match(form, /\(\) => `\$\{String\(route\.name \?\? ''\)\}\/\$\{String\(route\.params\.id \?\? ''\)\}`/)
})

test('역량 추천은 404·403 일 때만 주소의 작업 id 를 지우고, 일시 오류면 남겨 다시 읽게 한다', () => {
  const skill = src('features/experience/composables/useAiCompetencySuggestions.ts')
  assert.match(skill, /status === 404 \|\| status === 403/)
  // 일시 오류는 id 를 기억해 두고, 요청 버튼이 새 작업 대신 그 작업을 다시 읽는다.
  assert.match(skill, /unreadSavedId = value/)
  assert.match(skill, /if \(unreadSavedId !== null\) \{\s*void openSaved\(unreadSavedId\)\s*return\s*\}/)
  // 읽는 중에는 요청을 막는다.
  assert.match(skill, /isOpening\.value = true/)
  assert.match(skill, /isLoadingList\.value \|\| isOpening\.value/)
  // catch 가 무조건 dropAiJobId 를 부르지 않는다.
  assert.doesNotMatch(skill, /catch \{\s*dropAiJobId/)
})

test('실험 제안은 주소의 작업을 읽는 중(opening)에도 busy 로 보고 새 요청을 막는다', () => {
  const proposals = src('features/experiment/composables/useExperimentProposals.ts')
  assert.match(proposals, /const busy = computed\(\(\) => opening\.value \|\|/)
  assert.match(proposals, /opening\.value = true/)
  assert.match(proposals, /finally \{\s*if \(seq === openSeq\) opening\.value = false/)
  assert.match(proposals, /if \(busy\.value \|\| !jobRoleId\.value\) return/)
})

test('공고 도우미도 주소의 작업을 읽는 중에는 busy 로 보고 새 요청을 막는다. 회고는 폼이 loading 이라 해당 없다', () => {
  const helper = src('features/posting/composables/usePostingHelper.ts')
  assert.match(helper, /opening\.value \|\| \['pending', 'running'\]/)
  assert.match(helper, /if \(opening\.value\) return/)
  const retro = src('features/experiment/composables/useExperimentRetro.ts')
  assert.doesNotMatch(retro, /opening/)
})

test('역량 추천은 서버가 끝냈다고 알려 준 실패에서만 주소의 작업 id 를 지운다(폴링 통신 오류는 남긴다)', () => {
  const skill = src('features/experience/composables/useAiCompetencySuggestions.ts')
  assert.match(skill, /status === 'failed' && job\.finishedAt\.value !== null/)
  assert.doesNotMatch(skill, /status === 'succeeded' \|\| status === 'failed'\) dropAiJobId/)
  // 다시 시도는 지난 시도의 완료 시각을 비운다(이번 시도의 통신 오류를 서버 실패로 보지 않게)
  const ai = src('composables/useAiJob.ts')
  assert.match(ai, /async function retry\(\) \{[\s\S]*?finishedAt\.value = null[\s\S]*?status\.value = 'pending'/)
})

test('공유 AI 대기 화면(AiStatus)과 브리핑 카드는 건드리지 않았다', () => {
  assert.doesNotMatch(src('components/ai/AiStatus.vue'), /aiJobQuery/)
  assert.doesNotMatch(src('components/analysis/BriefingCard.vue'), /aiJobQuery/)
})
