import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (name) =>
  readFileSync(new URL(`../src/features/jobCompare/components/${name}`, import.meta.url), 'utf8')

test('AI 정리: 중단한 작업이 있으면 처음 버튼 대신 이어 보기 안내(AiStatus)를 보인다', () => {
  assert.match(
    read('JobCompareAi.vue'),
    /v-else-if="ai\.status\.value === 'idle' && !ai\.stoppedWaiting\.value"/,
  )
})

test('비교 그래프: 역량이 세 개보다 적으면 수치를 목록으로 모두 보인다', () => {
  assert.match(read('JobCompareChart.vue'), /<ul\s+v-if="rows\.length < 3"/)
})
