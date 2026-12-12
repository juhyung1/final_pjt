import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { nextTabIndex } from '../src/utils/tabKeys.ts'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('nextTabIndex: 좌우 순환, Home/End, 그 외 키는 null', () => {
  assert.equal(nextTabIndex('ArrowRight', 2, 3), 0)
  assert.equal(nextTabIndex('ArrowLeft', 0, 3), 2)
  assert.equal(nextTabIndex('Home', 2, 3), 0)
  assert.equal(nextTabIndex('End', 0, 3), 2)
  assert.equal(nextTabIndex('Enter', 0, 3), null)
  assert.equal(nextTabIndex('ArrowRight', 0, 0), null)
})

test('공고 상세: 탭 줄과 패널이 ARIA 로 이어지고 기존 구성요소·API 는 그대로 남는다', () => {
  const bar = read('src/components/posting/PostingTabBar.vue')
  assert.match(bar, /role="tablist"/)
  assert.match(bar, /role="tab"/)
  assert.match(bar, /:aria-selected=/)
  assert.match(bar, /:aria-controls=/)
  assert.match(bar, /overflow-x-auto/)
  assert.match(bar, /sticky top-header/)
  const view = read('src/views/job/PostingDetailView.vue')
  for (const id of ['body', 'requirements', 'manage']) {
    assert.match(view, new RegExp(`id="posting-panel-${id}"`))
    assert.match(view, new RegExp(`aria-labelledby="posting-tab-${id}"`))
  }
  for (const c of [
    'PostingHeader',
    'PostingActions',
    'PostingRequirements',
    'MyApplicationPanel',
    'PostingAiHelper',
    'BaseClampText',
  ]) {
    assert.match(view, new RegExp(`<${c}\\b`))
  }
})
