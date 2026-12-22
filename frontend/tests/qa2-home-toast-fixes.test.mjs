import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

test('홈 인사 줄에는 빠른 실행 버튼을 두지 않는다', () => {
  const src = read('../src/features/home/components/HomeGreeting.vue')
  assert.doesNotMatch(src, /<BaseButton/)
  assert.doesNotMatch(src, /체크아웃 시작/)
})

test('홈 내 직무 분석 카드의 버튼은 경험 기록하기다', () => {
  const src = read('../src/features/home/components/HomeAnalysisCard.vue')
  assert.match(src, />경험 기록하기</)
  assert.doesNotMatch(src, /첫 경험 기록하기</)
})

test('몰입 점수 5의 안내 글자는 매우다', () => {
  assert.match(read('../src/features/experience/components/ExperienceCheckinFields.vue'), /5 매우/)
  assert.match(read('../src/components/experiment/RetryIntentInput.vue'), /5 매우/)
})

test('토스트는 아래 가운데에 놓여 AI 도우미 버튼과 겹치지 않는다', () => {
  const src = read('../src/features/notification/components/NotificationToast.vue')
  // 기본 자리는 아래 가운데다. 모바일은 도우미 버튼 폭(right-20)을 비운다. 오른쪽 위는 새 알림(placement 'top-right')만 쓴다.
  assert.match(src, /fixed/)
  assert.match(src, /: 'right-20 bottom-[^']*left-4[^']*md:inset-x-4[^']*'/)
  assert.match(src, /safe-area-inset-bottom/)
  assert.match(src, /justify-center/)
  assert.match(src, /'top-right'/)
})
