import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { tabRectFromBounds } from '../src/utils/tabIndicator.ts'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('BaseButton: 처리 중 층은 이름 계산에서 빠지고 라벨 층은 항상 남는다', () => {
  const src = read('src/components/common/BaseButton.vue')
  // 라벨 층에는 aria-hidden 이 없다
  assert.doesNotMatch(src, /:aria-hidden="isIndicatorShown \|\| isSuccessShown/)
  // 성공 층이 이름이 되는 동안에는 라벨 층을 이름에서 빼서 "저장 저장됨"처럼 두 층이 겹쳐 읽히지 않게 한다
  assert.match(
    src,
    /:aria-hidden="isSuccessShown \|\| undefined"\s*>\s*<BaseIcon v-if="hasPlus"[^>]*\/>\s*<slot \/>/,
  )
  // 성공 층은 보일 때만 노출한다
  assert.match(src, /:aria-hidden="!isSuccessShown \|\| undefined"/)
  // 처리 중 층은 늘 aria-hidden
  assert.match(src, /!isIndicatorShown && 'opacity-0'\)" aria-hidden="true"/)
  // 스피너 안 글자는 이름에 섞이지 않게 비운다
  assert.match(src, /<BaseSpinner[^>]*label=""/)
})

test('BaseButton: 처리 중 안내는 버튼 밖 live 영역 한 곳에서만 읽고 aria-busy 를 건다', () => {
  const src = read('src/components/common/BaseButton.vue')
  assert.match(src, /<span v-if="loading[^"]*" class="sr-only" role="status">/)
  assert.match(src, /:aria-busy="loading \|\| undefined"/)
})

test('tabRectFromBounds: 컨테이너 기준 위치로 바꾸고 소수는 내림한다', () => {
  const rect = tabRectFromBounds(
    { left: 100.4, top: 20, width: 71.66, height: 38 },
    { left: 20.2, top: 20, width: 151.86, height: 38 },
    { left: 0, top: 0 },
  )
  assert.deepEqual(rect, { x: 80.2, y: 0, width: 71.66, height: 38 })
  // 막대 오른쪽 끝이 컨테이너 너비를 넘지 않는다(1px 넘침으로 가로 스크롤바가 생기던 문제)
  assert.ok(rect.x + rect.width <= 151.86)
})

test('tabRectFromBounds: 스크롤한 만큼 더한다', () => {
  const rect = tabRectFromBounds(
    { left: 50, top: 0, width: 60, height: 30 },
    { left: 10, top: 0, width: 100, height: 30 },
    { left: 25, top: 0 },
  )
  assert.equal(rect.x, 65)
})

test('BaseSegmentedControl: 막대 위치는 소수로 재서 넘침을 만들지 않는다', () => {
  const src = read('src/composables/useTabIndicator.ts')
  assert.match(src, /tabRectFromBounds\(/)
  assert.doesNotMatch(src, /offsetLeft|offsetWidth/)
})
