import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { allowsAppliedAt, buildApplicationPayload } from '../src/api/applicationRules.ts'

// 내 공고 관리(S-20)의 지원일 입력과 지원 관리(S-34) 줄의 지원일 표시.
// 값 규칙 자체(범위·지원 예정 불가)는 application-rules·application-mock 시험이 백엔드 소스와 맞춰 본다.
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const panel = read('../src/components/posting/MyApplicationPanel.vue')
const boardRow = read('../src/features/application/components/ApplicationBoardRow.vue')
const composable = read('../src/features/posting/composables/useMyApplication.ts')
const service = read(
  '../../backend/src/main/java/com/ssafy/jobslab/domain/application/service/ApplicationService.java',
)

test('서버는 지원 예정 상태에 지원일을 받지 않고, 화면도 그 상태에서는 칸을 막는다', () => {
  assert.match(service, /PLANNED\.equals\(status\)/)
  assert.match(service, /지원 예정 상태에는 지원일을 적을 수 없어요/)
  assert.equal(allowsAppliedAt('PLANNED'), false)
  assert.equal(allowsAppliedAt(''), false)
  for (const status of ['APPLIED', 'INTERVIEW', 'OFFER', 'REJECTED']) {
    assert.equal(allowsAppliedAt(status), true)
  }
})

test('지원 예정으로 바꿔 저장하면 이미 적은 지원일은 보내지 않는다', () => {
  const body = buildApplicationPayload({ status: 'PLANNED', memo: '', appliedAt: '2026-12-01' })
  assert.equal(body.appliedAt, null)
})

test('내 공고 관리에 지원일 날짜 칸이 있고 서버 범위·상태 규칙을 따른다', () => {
  assert.match(panel, /v-model="form\.appliedAt"/)
  assert.match(panel, /<BaseDateInput\s+v-model="form\.appliedAt"/)
  assert.match(panel, /:min="APPLIED_MIN"/)
  assert.match(panel, /:max="APPLIED_MAX"/)
  assert.match(panel, /:disabled="!app\.hasAppliedAt\.value \|\| saving \|\| deleting"/)
  assert.match(panel, /:error="fieldErrors\.appliedAt"/)
})

test('지원 예정이 되면 지원일 칸을 비운다', () => {
  assert.match(composable, /if \(!allowsAppliedAt\(status\)\) form\.appliedAt = ''/)
})

test('지원 관리 줄은 지원일이 있을 때만 보여 준다', () => {
  assert.match(
    boardRow,
    /v-if="row\.application\?\.appliedAt"[^>]*>\s*지원일 · \{\{ row\.application\.appliedAt \}\}/,
  )
})
