import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8')
const px = (css, name) => {
  const m = css.match(new RegExp(`${name}:\\s*([\\d.]+)rem`))
  assert.ok(m, `${name} 토큰이 있어야 한다`)
  return Number(m[1]) * 16
}

test('입력칸 전용 글자 토큰은 16px 이상이다(iOS Safari 포커스 확대 방지)', () => {
  assert.ok(px(read('styles/tokens.css'), '--ds-font-size-control') >= 16)
})

test('text-control 유틸리티가 컨트롤 토큰에 연결돼 있다', () => {
  assert.match(read('styles/main.css'), /--text-control:\s*var\(--ds-font-size-control\)/)
})

test('공용 입력칸 클래스와 어시스턴트 입력창은 text-md 가 아니라 text-control 을 쓴다', () => {
  for (const f of ['utils/field.ts', 'features/assistant/components/AssistantPanel.vue']) {
    const src = read(f)
    assert.match(src, /text-control/, f)
    assert.doesNotMatch(src, /\btext-(md|sm|xs|label)\b[^\n]*placeholder|px-3 [^\n]*\btext-md\b/, f)
  }
  assert.doesNotMatch(read('utils/field.ts'), /\btext-md\b.*text-text/)
})

test('cn() 이 text-control 을 글자 크기로 알아보고 text-text 색과 함께 남긴다', async () => {
  const { cn } = await import('../src/utils/cn.ts')
  const out = cn('text-control text-text')
  assert.match(out, /\btext-control\b/)
  assert.match(out, /\btext-text\b/)
})
