import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

// DOM 없이 소스 문자열로 고정하는 테스트(layout-scroll-padding.test.mjs 와 같은 방식).
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('focusPageHeading 은 열린 대화상자(body 로 옮겨 그려짐) 안에 초점이 있으면 건드리지 않는다', () => {
  const src = read('../src/utils/focusHeading.ts')
  assert.match(src, /closest\('\[role="dialog"\], \[aria-modal="true"\]'\)/)
})

test('날짜 빠른 선택은 saving 중 막히고, 두 종류 버튼 모두 disabled 를 받는다', () => {
  const presets = read('../src/components/common/BaseDatePresets.vue')
  assert.equal((presets.match(/:disabled="disabled"/g) ?? []).length, 2)
  const fields = read('../src/components/schedule/ScheduleFormFields.vue')
  assert.match(fields, /label="날짜 빠른 선택"\s+:disabled="saving"/)
})

test('회고 코칭은 요청한 적 없는 idle 에서만 새로 받기 버튼을 보이고, 그만 기다린 뒤에는 결과 다시 보기로 잇는다', () => {
  const card = read('../src/components/experiment/RetroCoaching.vue')
  assert.match(card, /status === 'idle' && !resumable/)
  assert.match(card, /\$emit\('restart'\)/)
  assert.match(card, /:resumable="resumable"/)
  assert.match(card, /@resume="\$emit\('resume'\)"/)
  const view = read('../src/views/record/ExperimentRetroView.vue')
  assert.match(view, /@restart="retro\.requestCoaching\(\)"/)
  assert.match(view, /:resumable="ai\.stoppedWaiting\.value"/)
  assert.match(view, /@resume="ai\.resume\(\)"/)
})
