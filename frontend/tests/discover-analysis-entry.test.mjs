import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  COMPARE_HOW,
  COMPARE_INTRO,
  compareDisabledReason,
} from '../src/features/jobCompare/jobCompareRules.ts'
import {
  ROLE_CARD_DISABLED_REASON,
  SHARE_MANAGE_LABEL,
  SHARE_MANAGE_ROUTE_NAME,
} from '../src/features/analysis/analysisEntryRules.ts'

test('비교 버튼이 꺼진 이유: 로그인·두 개 미만은 문구, READY 는 없음', () => {
  assert.equal(compareDisabledReason('LOGIN'), '로그인하면 쓸 수 있어요')
  assert.equal(compareDisabledReason('NEED_MORE'), '직무를 두 개 골라야 켜져요')
  assert.equal(compareDisabledReason('READY'), undefined)
})

test('직무 비교 안내 문구', () => {
  assert.match(COMPARE_INTRO, /두 개/)
  assert.match(COMPARE_HOW, /체크/)
})

test('분석 헤더: 공유 관리는 Shares 라우트로, 카드 버튼은 분석 전 이유 표시', () => {
  const header = readFileSync('src/components/analysis/AnalysisHeader.vue', 'utf8')
  const router = readFileSync('src/router/index.ts', 'utf8')
  assert.match(router, new RegExp(`path: '/shares',\\s+name: '${SHARE_MANAGE_ROUTE_NAME}'`))
  assert.ok(header.includes(`name: '${SHARE_MANAGE_ROUTE_NAME}'`))
  assert.ok(header.includes(SHARE_MANAGE_LABEL))
  assert.ok(header.includes('ROLE_CARD_DISABLED_REASON'))
  assert.ok(ROLE_CARD_DISABLED_REASON.length > 0)
})
