import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { MOUNT_FALLBACK_MS, mountWhenReady } from '../src/utils/mountWhenReady.ts'

const src = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const layout = src('../src/components/layout/AppLayout.vue')
const main = src('../src/main.ts')
const html = src('../index.html')
const css = src('../src/styles/main.css')
const base = src('../src/styles/base.css')

test('D-31: 화면 전환은 나가는 화면을 투명하게 만들지 않는다(page 전환, 들어올 때만 페이드)', () => {
  const transitions = layout.match(/<Transition[^>]*>/g) ?? []
  assert.equal(transitions.length, 4) // landing, auth(로그인·가입), bleed, 기본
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

test('D-31: 첫 이동이 끝난 뒤(router.isReady) 마운트하고, 실패·지연돼도 마운트한다', () => {
  assert.match(main, /mountWhenReady\(router\.isReady\(\), \(\) => app\.mount\('#app'\)\)/)
  assert.doesNotMatch(main, /^app\.mount\('#app'\)/m)
  assert.ok(main.indexOf('app.use(router)') < main.indexOf('router.isReady()'))
})

test('D-31: index.html 의 #app 안에 마운트 전 로딩 안내가 있다(접근 가능, 움직임 줄이기 대응)', () => {
  const app = html.match(/<div id="app">([\s\S]*?)<\/div>\s*<script/)
  assert.ok(app, '#app 안에 내용이 있어야 한다')
  assert.match(app[1], /role="status"/)
  assert.match(app[1], /불러오는 중/)
  assert.match(html, /prefers-reduced-motion: reduce[\s\S]*animation: none/)
  assert.match(html, /\.boot-loading[^}]*var\(--ds-color-surface/)
})

function fakeTimers() {
  const orig = { set: globalThis.setTimeout, clear: globalThis.clearTimeout }
  let fn = null
  let delay = null
  globalThis.setTimeout = (f, ms) => ((fn = f), (delay = ms), 1)
  globalThis.clearTimeout = () => {
    fn = null
  }
  return {
    fire: () => fn?.(),
    get delay() {
      return delay
    },
    restore() {
      globalThis.setTimeout = orig.set
      globalThis.clearTimeout = orig.clear
    },
  }
}

test('mountWhenReady: 이동이 끝나면 바로 한 번만 마운트하고 타이머는 정리한다', async () => {
  const t = fakeTimers()
  try {
    let n = 0
    await mountWhenReady(Promise.resolve(), () => n++)
    await Promise.resolve()
    assert.equal(n, 1)
    assert.equal(t.delay, MOUNT_FALLBACK_MS)
    t.fire() // 이미 정리돼 호출할 게 없다
    assert.equal(n, 1)
  } finally {
    t.restore()
  }
})

test('mountWhenReady: 이동이 실패해도 마운트한다', async () => {
  const t = fakeTimers()
  try {
    let n = 0
    mountWhenReady(Promise.reject(new Error('boom')), () => n++)
    await Promise.resolve().then(() => {})
    assert.equal(n, 1)
  } finally {
    t.restore()
  }
})

test('mountWhenReady: 이동이 멈춰 있어도 제한 시간 뒤 마운트하고, 늦게 끝나도 두 번 마운트하지 않는다', async () => {
  const t = fakeTimers()
  try {
    let n = 0
    let finish
    mountWhenReady(new Promise((r) => (finish = r)), () => n++)
    assert.equal(n, 0)
    t.fire()
    assert.equal(n, 1)
    finish()
    await Promise.resolve().then(() => {})
    assert.equal(n, 1)
  } finally {
    t.restore()
  }
})
