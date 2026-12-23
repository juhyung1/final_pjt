import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  analysisLook,
  applicationLook,
  experimentLook,
  reviewLook,
  shareLook,
} from '../src/utils/statusMark.ts'

const status = readFileSync(
  new URL('../src/components/common/BaseStatus.vue', import.meta.url),
  'utf8',
)

test('실험 네 상태는 모양이 서로 다르다', () => {
  const marks = ['PLANNED', 'IN_PROGRESS', 'COMPLETED', 'STOPPED'].map(
    (s) => experimentLook(s).mark,
  )
  assert.deepEqual(marks, ['todo', 'active', 'done', 'stopped'])
})

test('지원 상태는 단계가 나아갈수록 더 채워진다', () => {
  assert.equal(applicationLook('PLANNED').mark, 'todo')
  assert.ok(applicationLook('APPLIED').fill < applicationLook('INTERVIEW').fill)
  assert.equal(applicationLook('OFFER').mark, 'done')
  assert.equal(applicationLook('REJECTED').mark, 'stopped')
})

test('모르는 값도 깨지지 않고 글자가 읽는 방식과 같은 모양을 쓴다', () => {
  for (const value of [null, undefined, '', '???', 'toString'])
    assert.equal(experimentLook(value).mark, 'todo')
  assert.equal(shareLook('???').mark, 'on')
  assert.equal(analysisLook('???').mark, 'done')
  assert.equal(reviewLook('EDITED').mark, 'done')
})

test('상태 그림은 장식이고 글자가 뜻을 전한다', () => {
  assert.match(status, /<svg[\s\S]*?aria-hidden="true"/)
  assert.match(status, /<span class="min-w-0 truncate"><slot \/><\/span>/)
})
