import assert from 'node:assert/strict'
import test from 'node:test'
import {
  clearTextSkillJob,
  loadTextSkillJob,
  saveTextSkillJob,
  textSkillJobKey,
} from '../src/utils/textSkillJobStore.ts'

function memory() {
  const m = new Map()
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  }
}

test('새로고침 뒤: 같은 글이면 저장한 작업 id 를 복원한다', () => {
  const s = memory()
  const key = textSkillJobKey('PROJECT', '  백엔드 API 를 만들었다  ')
  saveTextSkillJob(s, 41, key)
  assert.equal(loadTextSkillJob(s, textSkillJobKey('PROJECT', '백엔드 API 를 만들었다')), 41)
})

test('글이 바뀌면(키 불일치) 복원하지 않는다', () => {
  const s = memory()
  saveTextSkillJob(s, 41, textSkillJobKey('PROJECT', '첫 글입니다 열 자 넘게'))
  assert.equal(loadTextSkillJob(s, textSkillJobKey('PROJECT', '다른 글입니다 열 자 넘게')), null)
  assert.equal(loadTextSkillJob(s, textSkillJobKey('STUDY', '첫 글입니다 열 자 넘게')), null)
})

test('완료·만료·실패로 지우면 복원하지 않는다', () => {
  const s = memory()
  const key = textSkillJobKey('', '글 글 글 글 글 글 글 글 글 글')
  saveTextSkillJob(s, 7, key)
  clearTextSkillJob(s)
  assert.equal(loadTextSkillJob(s, key), null)
})

test('깨진 값이나 저장 오류는 조용히 무시한다', () => {
  const s = memory()
  s.setItem('jobslab.textSkillJob', '{not json')
  assert.equal(loadTextSkillJob(s, 'k'), null)
  const broken = {
    getItem: () => { throw new Error('x') },
    setItem: () => { throw new Error('x') },
    removeItem: () => { throw new Error('x') },
  }
  assert.doesNotThrow(() => saveTextSkillJob(broken, 1, 'k'))
  assert.equal(loadTextSkillJob(broken, 'k'), null)
  assert.doesNotThrow(() => clearTextSkillJob(broken))
})

import {
  clearTextSkillResult,
  loadTextSkillResult,
  reconcileConfirmed,
  saveTextSkillResult,
  TEXT_SKILL_RESULT_KEY,
} from '../src/utils/textSkillJobStore.ts'

const chip = (id, state = 'suggested') => ({
  id,
  competency: { id, name: `역량${id}` },
  level: 1,
  reason: '이유',
  state,
})

test('결과: 저장하면 같은 글에서 칩과 ✓·✕ 상태를 복원한다', () => {
  const s = memory()
  const key = textSkillJobKey('PROJECT', '글')
  saveTextSkillResult(s, key, [chip(1, 'confirmed'), chip(2, 'excluded')])
  assert.deepEqual(loadTextSkillResult(s, key).map((i) => i.state), ['confirmed', 'excluded'])
})

test('결과: 글 본문은 저장하지 않는다', () => {
  const s = memory()
  saveTextSkillResult(s, textSkillJobKey('PROJECT', '비밀 본문'), [chip(1)])
  assert.ok(!s.getItem(TEXT_SKILL_RESULT_KEY).includes('비밀 본문'))
})

test('결과: 글이 바뀌면 복원하지 않는다', () => {
  const s = memory()
  saveTextSkillResult(s, textSkillJobKey('PROJECT', '글'), [chip(1)])
  assert.equal(loadTextSkillResult(s, textSkillJobKey('PROJECT', '다른 글')), null)
})

test('결과: 저장 성공 때 지우면 더는 복원되지 않는다', () => {
  const s = memory()
  const key = textSkillJobKey('PROJECT', '글')
  saveTextSkillResult(s, key, [chip(1)])
  clearTextSkillResult(s)
  assert.equal(loadTextSkillResult(s, key), null)
})

test('결과: 깨진 값·모양이 다른 값·저장 불가 저장소는 무시한다', () => {
  const key = textSkillJobKey('PROJECT', '글')
  for (const raw of ['{깨짐', '[]', JSON.stringify({ hash: 'x', items: [{}] })]) {
    const s = memory()
    s.setItem(TEXT_SKILL_RESULT_KEY, raw)
    assert.equal(loadTextSkillResult(s, key), null)
  }
  const full = {
    getItem: () => null,
    setItem: () => {
      throw new Error('quota')
    },
    removeItem: () => {},
  }
  assert.doesNotThrow(() => saveTextSkillResult(full, key, [chip(1)]))
})

import { readFileSync } from 'node:fs'

test('순서(Codex P2): 저장된 글 복원 watcher 는 experienceId 초기화 watcher 뒤에 있다', () => {
  const src = readFileSync(
    new URL('../src/features/experience/composables/useAiCompetencySuggestions.ts', import.meta.url),
    'utf8',
  )
  const reset = src.indexOf('    experienceId,\n    () => {')
  const restore = src.indexOf('void restoreTextJob()', reset)
  assert.ok(reset > 0 && restore > 0)
  assert.ok(restore > reset)
})

// ---- 두 번째 리뷰 5건 (Codex PR #655) ----
const ITEM = { id: 3, competency: { id: 3, name: 'Java' }, level: 2, state: 'suggested' }

test('reason 이 null 이어도 빈 문자열로 저장·복원한다', () => {
  const s = memory()
  const key = textSkillJobKey('PROJECT', '글 글 글 글 글 글 글 글 글 글', 1)
  saveTextSkillResult(s, key, [{ ...ITEM, reason: null }])
  assert.deepEqual(loadTextSkillResult(s, key), [{ ...ITEM, reason: '' }])
})

test('다른 사용자는 같은 글이어도 키가 달라 결과·작업을 복원하지 못한다', () => {
  const s = memory()
  const a = textSkillJobKey('PROJECT', '같은 글 같은 글 같은 글', 1)
  const b = textSkillJobKey('PROJECT', '같은 글 같은 글 같은 글', 2)
  saveTextSkillResult(s, a, [{ ...ITEM, reason: 'r' }])
  saveTextSkillJob(s, 9, a)
  assert.equal(loadTextSkillResult(s, b), null)
  assert.equal(loadTextSkillJob(s, b), null)
})

test('보낸 글 키로 저장하면 그 사이 고친 글에는 결과가 붙지 않는다', () => {
  const s = memory()
  const submitted = textSkillJobKey('PROJECT', '보낸 글 보낸 글 보낸 글', 1)
  const edited = textSkillJobKey('PROJECT', '고친 글 고친 글 고친 글', 1)
  saveTextSkillResult(s, submitted, [{ ...ITEM, reason: 'r' }])
  assert.equal(loadTextSkillResult(s, edited), null)
  assert.notEqual(loadTextSkillResult(s, submitted), null)
})

test('새 요청 중에도 옛 결과는 남고 대기 작업과 함께 저장된다(대기 작업이 먼저 복원된다)', () => {
  const s = memory()
  const key = textSkillJobKey('PROJECT', '같은 글 같은 글 같은 글', 1)
  saveTextSkillResult(s, key, [{ ...ITEM, reason: 'old' }])
  saveTextSkillJob(s, 12, key) // 새 작업 접수
  assert.equal(loadTextSkillJob(s, key), 12)
  assert.equal(loadTextSkillResult(s, key)[0].reason, 'old')
})

test('새 작업이 성공하면 결과를 덮어쓴다', () => {
  const s = memory()
  const key = textSkillJobKey('PROJECT', '같은 글 같은 글 같은 글', 1)
  saveTextSkillResult(s, key, [{ ...ITEM, reason: 'old' }])
  saveTextSkillResult(s, key, [{ ...ITEM, reason: 'new' }])
  assert.equal(loadTextSkillResult(s, key)[0].reason, 'new')
})

test('새 작업이 실패·만료해 작업 id 만 지워도 옛 결과는 남는다', () => {
  const s = memory()
  const key = textSkillJobKey('PROJECT', '같은 글 같은 글 같은 글', 1)
  saveTextSkillResult(s, key, [{ ...ITEM, reason: 'old' }])
  saveTextSkillJob(s, 12, key)
  clearTextSkillJob(s)
  assert.equal(loadTextSkillJob(s, key), null)
  assert.equal(loadTextSkillResult(s, key)[0].reason, 'old')
})

test('글이 바뀌면 남은 옛 결과·작업은 무시한다', () => {
  const s = memory()
  const key = textSkillJobKey('PROJECT', '같은 글 같은 글 같은 글', 1)
  const other = textSkillJobKey('PROJECT', '다른 글 다른 글 다른 글', 1)
  saveTextSkillResult(s, key, [{ ...ITEM, reason: 'old' }])
  saveTextSkillJob(s, 12, key)
  assert.equal(loadTextSkillResult(s, other), null)
  assert.equal(loadTextSkillJob(s, other), null)
})

test('소스: 요청은 저장된 결과를 지우지 않고, 접수 즉시 작업 id 를 저장하고, 실패·만료 때 결과를 복원한다', async () => {
  const { readFileSync } = await import('node:fs')
  const src = readFileSync(
    new URL('../src/features/experience/composables/useAiCompetencySuggestions.ts', import.meta.url),
    'utf8',
  )
  assert.doesNotMatch(src, /clearTextSkillResult/)
  assert.match(src, /saveTextSkillJob\(sessionStorage, id, submittedKey/)
  assert.match(src, /status === 'failed' \|\| status === 'timeout'\) && experienceId\(\) === null\) restoreSavedResult/)
  // 대기 작업(loadTextSkillJob)을 먼저 보고, 없을 때만 저장된 결과를 복원한다
  assert.ok(src.indexOf('loadTextSkillJob(sessionStorage, key)') < src.indexOf('restoreSavedResult(key)'))
})

test('확정 직후 새로고침해 폼에 태그가 없으면 확정 칩을 다시 고를 수 있는 추천으로 돌린다', () => {
  const item = (id, state) => ({ ...ITEM, id, competency: { id, name: `역량${id}` }, reason: 'r', state })
  const saved = [item(1, 'confirmed'), item(2, 'confirmed'), item(3, 'excluded'), item(4, 'suggested')]
  const states = reconcileConfirmed(saved, (id) => id === 2).map((i) => i.state)
  assert.deepEqual(states, ['suggested', 'confirmed', 'excluded', 'suggested'])
  assert.equal(saved[0].state, 'confirmed') // 입력은 바꾸지 않는다
})
