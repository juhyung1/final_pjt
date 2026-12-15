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
