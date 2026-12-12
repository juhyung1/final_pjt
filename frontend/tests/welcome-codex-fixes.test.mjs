import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('기능 찾아보기: 새 랜딩 경로를 가리킨다', () => {
  const src = read('../../docs/OWNERSHIP.md')
  assert.match(src, /features\/welcome/)
  assert.match(src, /WelcomeView\.vue/)
})
