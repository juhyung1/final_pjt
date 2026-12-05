import assert from 'node:assert/strict'
import test from 'node:test'
import { cn } from '../src/utils/cn.ts'

// 커스텀 토큰(text-caption 등)을 tailwind-merge 가 색으로 착각해 지워 버리던 문제의 회귀 테스트.
test('글자 크기 토큰과 글자 색 토큰이 함께 남는다', () => {
  assert.equal(
    cn('text-caption font-semibold', 'text-primary-ink'),
    'text-caption font-semibold text-primary-ink',
  )
  assert.equal(cn('text-body-sm text-white'), 'text-body-sm text-white')
})

test('같은 종류의 클래스는 뒤에 온 것만 남긴다', () => {
  assert.equal(cn('px-2 px-3'), 'px-3')
  assert.equal(cn('text-caption', 'text-label'), 'text-label')
  assert.equal(cn('bg-white', 'bg-primary'), 'bg-primary')
  assert.equal(cn('rounded-control', 'rounded-card'), 'rounded-card')
})

test('거짓 값은 무시한다', () => {
  assert.equal(cn('flex', false, null, undefined, 'gap-2'), 'flex gap-2')
})
