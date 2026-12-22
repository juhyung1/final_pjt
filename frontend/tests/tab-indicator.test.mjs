import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { syncObserved, tabIndicatorStyle, tabRectFromBounds } from '../src/utils/tabIndicator.ts'

test('tabIndicatorStyle: 눌린 탭이 없으면 막대를 숨긴다', () => {
  assert.deepEqual(tabIndicatorStyle(null), { display: 'none' })
})

test('tabIndicatorStyle: 위치는 translate, 크기는 width·height 로 준다', () => {
  assert.deepEqual(tabIndicatorStyle({ x: 40, y: 2, width: 96, height: 36 }), {
    width: '96px',
    height: '36px',
    transform: 'translate(40px, 2px)',
  })
})

test('tabRectFromBounds: 테두리가 없는 컨테이너는 그대로 잰다', () => {
  const box = { left: 100, top: 50, width: 300, height: 40 }
  const tab = { left: 150, top: 54, width: 80, height: 32 }
  assert.deepEqual(tabRectFromBounds(tab, box), { x: 50, y: 4, width: 80, height: 32 })
  assert.deepEqual(tabRectFromBounds(tab, box, { left: 0, top: 0 }, { left: 0, top: 0 }), {
    x: 50,
    y: 4,
    width: 80,
    height: 32,
  })
})

test('tabRectFromBounds: 1px 테두리 컨테이너는 테두리를 빼서 막대가 1px 밀리지 않는다', () => {
  // 컨테이너 바깥 테두리 왼쪽 100, 첫 탭은 테두리 안쪽에서 바로 시작(101). absolute 막대 기준점은 테두리 안쪽이라 x 는 0 이어야 한다.
  const box = { left: 100, top: 50, width: 300, height: 42 }
  const tab = { left: 101, top: 51, width: 80, height: 40 }
  assert.deepEqual(tabRectFromBounds(tab, box, { left: 0, top: 0 }, { left: 1, top: 1 }), {
    x: 0,
    y: 0,
    width: 80,
    height: 40,
  })
  // 테두리를 빼지 않으면 1px 밀린다(이번에 고친 동작)
  assert.deepEqual(tabRectFromBounds(tab, box), { x: 1, y: 1, width: 80, height: 40 })
  // 스크롤과 함께 써도 테두리만큼만 빠진다
  assert.equal(tabRectFromBounds(tab, box, { left: 20, top: 0 }, { left: 1, top: 1 }).x, 20)
})

// --- 건수가 늦게 채워지면 탭 폭만 바뀐다: 탭도 하나씩 지켜본다(WT-07) ---
function fakeObserver() {
  const calls = []
  return {
    calls,
    observe: (t) => calls.push(['observe', t]),
    unobserve: (t) => calls.push(['unobserve', t]),
  }
}

test('syncObserved: 새 탭만 지켜보고, 같은 목록이면 아무것도 다시 부르지 않는다', () => {
  const observer = fakeObserver()
  const observed = new Set()
  assert.equal(syncObserved(observer, observed, ['a', 'b']), true)
  assert.deepEqual(observer.calls, [['observe', 'a'], ['observe', 'b']])
  // 다시 observe 하면 콜백이 또 불려 재측정이 끝없이 돈다
  assert.equal(syncObserved(observer, observed, ['a', 'b']), false)
  assert.equal(observer.calls.length, 2)
})

test('syncObserved: 늘어난 탭은 지켜보고 사라진 탭은 그만 본다', () => {
  const observer = fakeObserver()
  const observed = new Set()
  syncObserved(observer, observed, ['a', 'b'])
  observer.calls.length = 0
  assert.equal(syncObserved(observer, observed, ['b', 'c']), true)
  assert.deepEqual(observer.calls, [['unobserve', 'a'], ['observe', 'c']])
  assert.equal(syncObserved(observer, observed, []), true)
  assert.equal(observed.size, 0)
})

test('useTabIndicator 는 탭을 지켜보고, 목록이 바뀐 때만 다시 재고, 끝나면 모두 끊는다', () => {
  const src = readFileSync(new URL('../src/composables/useTabIndicator.ts', import.meta.url), 'utf8')
  assert.match(src, /querySelectorAll\('\[data-tab-active\]'\)/)
  assert.match(src, /onUpdated\(\(\) => \{\s*if \(observeTabs\(\)\) measure\(\)/)
  assert.match(src, /observer\?\.disconnect\(\)\s*observedTabs\.clear\(\)/)
})
