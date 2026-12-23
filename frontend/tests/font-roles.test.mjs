import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { cn } from '../src/utils/cn.ts'

const tokens = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8')
const px = (name) =>
  Number(tokens.match(new RegExp(`--ds-font-size-${name}: ([\\d.]+)rem`))[1]) * 16

test('글자 크기: 본문 15, 보조 14, 칩 12·13, 가장 작은 글자 11', () => {
  assert.deepEqual(['md', 'body-md', 'sm', 'label', 'chip', 'xs'].map(px), [15, 15, 14, 14, 13, 12])
  const all = [...tokens.matchAll(/--ds-font-size-[\w-]+: ([\d.]+)rem/g)].map((m) => m[1] * 16)
  assert.equal(Math.min(...all), 11)
})

test('굵기는 400·500·600 세 단계다', () => {
  const weights = [...tokens.matchAll(/--ds-weight-\w+: (\d+)/g)].map((m) => m[1])
  assert.deepEqual([...new Set(weights)], ['400', '500', '600'])
})

test('칩 글자 크기는 색 클래스와 합쳐도 남는다', () => {
  assert.equal(cn('text-chip', 'text-ink-soft'), 'text-chip text-ink-soft')
})
