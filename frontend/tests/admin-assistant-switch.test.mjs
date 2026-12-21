import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ACTIVE_NOTE,
  INACTIVE_NOTE,
  KEY_MISSING_NOTE,
  OFF_NOTE,
  assistantSwitchView,
} from '../src/features/admin/assistantSwitch.ts'

test('상태를 받기 전에는 스위치를 누를 수 없다', () => {
  const view = assistantSwitchView(null, false)
  assert.equal(view.disabled, true)
  assert.equal(view.checked, false)
})
test('키가 없으면 스위치가 켜져 있어도 막고 이유를 적는다', () => {
  const view = assistantSwitchView({ enabled: true, keyConfigured: false, active: false }, false)
  assert.equal(view.disabled, true)
  assert.equal(view.checked, true)
  assert.equal(view.note, KEY_MISSING_NOTE)
})
test('키가 있고 꺼져 있으면 켤 수 있고 "준비 중" 안내를 한다', () => {
  const view = assistantSwitchView({ enabled: false, keyConfigured: true, active: false }, false)
  assert.deepEqual(
    { checked: view.checked, disabled: view.disabled, label: view.statusLabel, note: view.note },
    { checked: false, disabled: false, label: '꺼짐', note: OFF_NOTE },
  )
})
test('켜져 있고 실제로 열려 있으면 열림 안내, 서버 설정으로 닫혀 있으면 그 이유를 적는다', () => {
  assert.equal(
    assistantSwitchView({ enabled: true, keyConfigured: true, active: true }, false).note,
    ACTIVE_NOTE,
  )
  assert.equal(
    assistantSwitchView({ enabled: true, keyConfigured: true, active: false }, false).note,
    INACTIVE_NOTE,
  )
})
test('저장 중에는 다시 누를 수 없다', () => {
  assert.equal(
    assistantSwitchView({ enabled: false, keyConfigured: true, active: false }, true).disabled,
    true,
  )
})
