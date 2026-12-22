import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('챕터 패널: 낮은 화면(높이 600px 이하)에서는 가로 배치로 줄인다', () => {
  const src = read('../src/features/welcome/components/ChapterPanel.vue')
  assert.match(src, /\[@media\(max-height:600px\)\]:grid-cols-12/)
  assert.match(src, /\[@media\(max-height:600px\)\]:hidden/)
})

test('기능 찾아보기: 새 랜딩 경로를 가리킨다', () => {
  const src = read('../../docs/OWNERSHIP.md')
  assert.match(src, /features\/welcome/)
  assert.match(src, /WelcomeView\.vue/)
})
