import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { initialPostingTab, navigableTabs, nextTabIndex, visibleSelection } from '../src/utils/tabKeys.ts'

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
    'PostingDutiesCard',
  ]) {
    assert.match(view, new RegExp(`<${c}\\b`))
  }
  // 원문 6줄 접기(더 보기/접기)는 "주요 업무" 카드 컴포넌트 안에 있다(WT-07).
  assert.match(read('src/components/posting/PostingDutiesCard.vue'), /<BaseClampText\b/)
})

test('navigableTabs: 넓은 화면에서는 mobileOnly 탭을 키보드 이동에서 뺀다', () => {
  const tabs = [{ value: 'body' }, { value: 'requirements' }, { value: 'manage', mobileOnly: true }]
  assert.deepEqual(navigableTabs(tabs, true).map((t) => t.value), ['body', 'requirements'])
  assert.equal(navigableTabs(tabs, false).length, 3)
  // 데스크톱에서 requirements 에서 오른쪽 화살표 → body 로 순환
  assert.equal(nextTabIndex('ArrowRight', 1, navigableTabs(tabs, true).length), 0)
  assert.equal(nextTabIndex('End', 0, navigableTabs(tabs, true).length), 1)
})

test('initialPostingTab: aiJobId 가 있으면 manage, 없으면 body', () => {
  assert.equal(initialPostingTab('12'), 'manage')
  assert.equal(initialPostingTab(''), 'body')
  // 넓은 화면은 manage 탭이 숨겨지므로 알림이 있어도 body
  assert.equal(initialPostingTab('12', true), 'body')
})

test('visibleSelection: 넓은 화면에서 숨은 manage 선택은 body 로, 좁은 화면은 그대로', () => {
  assert.equal(visibleSelection('manage', true), 'body')
  assert.equal(visibleSelection('manage', false), 'manage')
  assert.equal(visibleSelection('requirements', true), 'requirements')
})

test('공고 상세: 탭 줄과 모든 패널(모바일 manage 포함)이 한 부모 아래에 있고 선택은 보이는 탭으로 맞춘다', () => {
  const view = read('src/views/job/PostingDetailView.vue')
  assert.match(view, /<PostingTabBar v-model="shownTab"/)
  assert.match(view, /visibleSelection\(/)
  // 탭 줄 ~ manage 패널(aside) 사이에 닫히지 않은 최상위 flex 컨테이너가 하나: 왼쪽 열은 좁은 화면에서 contents
  assert.match(view, /max-lg:contents/)
})

test('공고 상세: 탭 줄은 헤더보다 낮은 z-sticky, 모바일 왼쪽 열은 contents, aiJobId 를 감시한다', () => {
  const bar = read('src/components/posting/PostingTabBar.vue')
  assert.match(bar, /z-sticky/)
  assert.doesNotMatch(bar, /z-header/)
  const view = read('src/views/job/PostingDetailView.vue')
  assert.match(view, /max-lg:contents/)
  assert.match(view, /watch\(aiJobId/)
})
