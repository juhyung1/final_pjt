import assert from 'node:assert/strict'
import test from 'node:test'
import { experienceTitle } from '../src/utils/experienceTitle.ts'

test('제목이 있으면 제목을, 없으면 한 일 첫 줄을 쓴다', () => {
  assert.equal(
    experienceTitle({ title: ' 로그인 API 구현 ', task: '긴 설명\n둘째 줄' }),
    '로그인 API 구현',
  )
  assert.equal(experienceTitle({ title: '', task: '긴 설명\n둘째 줄' }), '긴 설명')
  assert.equal(experienceTitle({ task: '한 줄만' }), '한 줄만')
  assert.equal(experienceTitle({ title: null, task: '  앞뒤 공백  ' }), '앞뒤 공백')
})
