import assert from 'node:assert/strict'
import test from 'node:test'
import {
  EXPERIENCE_STEPS,
  firstErrorStep,
  initialStep,
  stepOfField,
} from '../src/features/experience/experienceSteps.ts'

test('새 기록과 수정 모두 한 일·역량 두 단계다', () => {
  assert.deepEqual(
    EXPERIENCE_STEPS.map((s) => s.label),
    ['한 일', '역량'],
  )
})

test('오류가 있는 가장 앞 단계로 돌아가고, 칸에 붙지 않는 오류면 그대로 있는다', () => {
  assert.equal(stepOfField('competencies[0].level'), 2)
  assert.equal(firstErrorStep({ competencies: '수준', title: '제목' }), 1)
  assert.equal(firstErrorStep({ title: '', competencies: '수준' }), 2)
  assert.equal(firstErrorStep({ title: '' }), null)
})

test('AI 추천 알림이나 기다리던 추천으로 수정 화면을 열면 역량 단계부터 보인다', () => {
  assert.equal(initialStep(true, { step: '2' }), 2)
  assert.equal(initialStep(true, { aiJobId: '3' }), 2)
  assert.equal(initialStep(true, {}), 1)
  assert.equal(initialStep(false, { step: '2' }), 1)
})
