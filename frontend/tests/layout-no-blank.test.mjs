import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const src = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const layout = src('../src/components/layout/AppLayout.vue')
const main = src('../src/main.ts')
const css = src('../src/styles/main.css')
const base = src('../src/styles/base.css')

test('D-31: 화면 전환은 나가는 화면을 투명하게 만들지 않는다(page 전환, 들어올 때만 페이드)', () => {
  const transitions = layout.match(/<Transition[^>]*>/g) ?? []
  assert.equal(transitions.length, 3)
  for (const tag of transitions) assert.match(tag, /name="page"/)
  assert.doesNotMatch(css, /\.page-leave/)
  assert.match(css, /\.page-enter-active\s*\{[^}]*opacity/)
})

test('D-31: 들어오는 화면의 시작 투명도는 0 이 아니다(빈 화면 구간 없음)', () => {
  const m = css.match(/\.page-enter-from\s*\{\s*opacity:\s*([\d.]+)/)
  assert.ok(m, 'page-enter-from 규칙이 있어야 한다')
  assert.ok(Number(m[1]) >= 0.4 && Number(m[1]) < 1)
})

test('움직임 줄이기 설정에서는 전환 시간이 거의 0 이다', () => {
  assert.match(base, /prefers-reduced-motion: reduce[\s\S]*transition-duration: 0\.01ms !important/)
})

test('D-31: 첫 이동이 끝난 뒤(router.isReady) 마운트하고, 실패해도 마운트한다', () => {
  assert.match(main, /router\.isReady\(\)\.finally\(\(\) => app\.mount\('#app'\)\)/)
  assert.doesNotMatch(main, /^app\.mount\('#app'\)/m)
  assert.ok(main.indexOf('app.use(router)') < main.indexOf('router.isReady()'))
})
