import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { BACK_TO_TOP_MIN_PX, shouldShowBackToTop } from '../src/utils/backToTop.ts'

test('shouldShowBackToTop: 정한 높이보다 더 내려왔을 때만', () => {
  assert.equal(shouldShowBackToTop(0), false)
  assert.equal(shouldShowBackToTop(BACK_TO_TOP_MIN_PX), false)
  assert.equal(shouldShowBackToTop(BACK_TO_TOP_MIN_PX + 1), true)
})

test('화면마다 켜는 표시(meta.backToTop) 없이 모든 화면에서 같은 기준으로 뜬다', () => {
  const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')
  for (const path of [
    'components/layout/AppBackToTop.vue',
    'router/index.ts',
    'router/communityRoutes.ts',
  ])
    assert.doesNotMatch(read(path), /backToTop: true|meta\.backToTop/)
})
