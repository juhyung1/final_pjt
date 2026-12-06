import assert from 'node:assert/strict'
import test from 'node:test'
import { cn } from '../src/utils/cn.ts'

// 커스텀 토큰(text-xs 등)을 tailwind-merge 가 색으로 착각해 지워 버리던 문제의 회귀 테스트.
test('글자 크기 토큰과 글자 색 토큰이 함께 남는다', () => {
  assert.equal(
    cn('text-xs font-semibold', 'text-primary-800'),
    'text-xs font-semibold text-primary-800',
  )
  assert.equal(cn('text-sm text-white'), 'text-sm text-white')
  // 색 이름이 text 인 토큰(semantic/text, text-muted, text-inverse)도 글자 색으로 취급한다.
  assert.equal(cn('text-label text-text-muted'), 'text-label text-text-muted')
  assert.equal(cn('text-title-lg text-text'), 'text-title-lg text-text')
})

test('같은 종류의 클래스는 뒤에 온 것만 남긴다', () => {
  assert.equal(cn('px-2 px-3'), 'px-3')
  assert.equal(cn('text-xs', 'text-label'), 'text-label')
  assert.equal(cn('bg-white', 'bg-primary-600'), 'bg-primary-600')
  assert.equal(cn('text-text', 'text-text-muted'), 'text-text-muted')
  assert.equal(cn('rounded-md', 'rounded-lg'), 'rounded-lg')
  assert.equal(cn('shadow-md', 'shadow-lg'), 'shadow-lg')
})

test('거짓 값은 무시한다', () => {
  assert.equal(cn('flex', false, null, undefined, 'gap-2'), 'flex gap-2')
})
