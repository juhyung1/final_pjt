import assert from 'node:assert/strict'
import test from 'node:test'
import { isEscape, isImeComposing, isSubmitShortcut } from '../src/utils/keyboard.ts'

const key = (over) => ({ key: 'Enter', ctrlKey: false, metaKey: false, ...over })

test('isSubmitShortcut: Ctrl+Enter 와 Cmd+Enter 는 true, 그냥 Enter 는 false', () => {
  assert.equal(isSubmitShortcut(key({ ctrlKey: true })), true)
  assert.equal(isSubmitShortcut(key({ metaKey: true })), true)
  assert.equal(isSubmitShortcut(key({})), false)
  assert.equal(isSubmitShortcut(key({ key: 'a', ctrlKey: true })), false)
})

test('isSubmitShortcut: 한글 조합 입력 중(isComposing·229)에는 false', () => {
  assert.equal(isSubmitShortcut(key({ ctrlKey: true, isComposing: true })), false)
  assert.equal(isSubmitShortcut(key({ ctrlKey: true, keyCode: 229 })), false)
  assert.equal(isImeComposing({ isComposing: false, keyCode: 13 }), false)
})

test('isEscape: 조합 중이 아닌 Esc 만', () => {
  assert.equal(isEscape(key({ key: 'Escape' })), true)
  assert.equal(isEscape(key({ key: 'Escape', isComposing: true })), false)
})

test('isImeComposing: 조합 중 Enter·방향키는 true(검색어 목록이 가로채지 않는 기준)', () => {
  assert.equal(isImeComposing({ isComposing: true, keyCode: 13 }), true)
  assert.equal(isImeComposing({ isComposing: false, keyCode: 229 }), true)
  assert.equal(isImeComposing({ isComposing: false, keyCode: 40 }), false)
})
