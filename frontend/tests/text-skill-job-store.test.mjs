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
  const restore = src.indexOf('() => void restoreTextJob()')
  assert.ok(reset > 0 && restore > 0)
  assert.ok(restore > reset)
})
