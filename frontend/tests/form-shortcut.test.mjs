import assert from 'node:assert/strict'
import test from 'node:test'
import { canSubmitWithShortcut } from '../src/utils/formShortcut.ts'

test('canSubmitWithShortcut: 제출 버튼이 저장 중(disabled)이면 단축키로 제출하지 않는다', () => {
  assert.equal(canSubmitWithShortcut([{ type: 'text' }, { type: 'submit', disabled: true }]), false)
})

test('canSubmitWithShortcut: 제출 버튼이 살아 있거나 아예 없으면 제출한다', () => {
  assert.equal(canSubmitWithShortcut([{ type: 'text' }, { type: 'submit', disabled: false }]), true)
  assert.equal(canSubmitWithShortcut([{ type: 'text' }]), true)
  assert.equal(canSubmitWithShortcut([]), true)
})

test('canSubmitWithShortcut: 제출 버튼이 여럿이면 하나라도 살아 있을 때 제출한다', () => {
  const controls = [
    { type: 'submit', disabled: true },
    { type: 'submit', disabled: false },
  ]
  assert.equal(canSubmitWithShortcut(controls), true)
})
