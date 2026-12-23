import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'

// 진행 상태 문구는 "저장 중"처럼 줄임표 없이 끝낸다(12/23). 긴 글 줄임표나 입력 예시는 해당하지 않는다.
const src = new URL('../src/', import.meta.url)

test('진행 상태 문구 끝에 줄임표를 붙이지 않는다', () => {
  const found = readdirSync(src, { recursive: true })
    .map((name) => name.replaceAll('\\', '/'))
    .filter((name) => /\.(vue|ts|js)$/.test(name))
    .filter((name) => /중(이에요)?(…|\.\.\.)/.test(readFileSync(new URL(name, src), 'utf8')))
  assert.deepEqual(found, [])
})
