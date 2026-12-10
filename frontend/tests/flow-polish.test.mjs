import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { proposalQuery, readCompetencyHint } from '../src/utils/proposalQuery.ts'
import {
  ANALYSIS_NEEDS_HINT,
  MIN_EXPERIENCES,
  MIN_PREFERENCE_DAYS,
} from '../src/utils/analysisRules.ts'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

// --- 6. 이 역량 채우기: 실험 제안에 직무와 역량을 넘긴다 ---
test('proposalQuery 는 직무와 역량을 문자열 쿼리로 만든다', () => {
  assert.deepEqual(proposalQuery(3, { id: 12, name: '테스트 자동화' }), {
    jobRoleId: '3',
    competencyId: '12',
    competencyName: '테스트 자동화',
  })
})

test('proposalQuery 는 역량이 없거나 id·이름이 잘못되면 직무만 넘긴다', () => {
  assert.deepEqual(proposalQuery('3'), { jobRoleId: '3' })
  assert.deepEqual(proposalQuery('3', null), { jobRoleId: '3' })
  assert.deepEqual(proposalQuery('3', { id: 'x', name: '이름' }), { jobRoleId: '3' })
  assert.deepEqual(proposalQuery('3', { id: 5, name: '   ' }), { jobRoleId: '3' })
})

test('proposalQuery 는 긴 이름을 40자로 자른다', () => {
  const q = proposalQuery(1, { id: 1, name: '가'.repeat(100) })
  assert.equal(q.competencyName.length, 40)
})

test('readCompetencyHint 는 주소 쿼리에서 역량을 읽고, 잘못된 값은 없는 것으로 본다', () => {
  assert.deepEqual(readCompetencyHint({ competencyId: '12', competencyName: ' 협업 ' }), {
    id: '12',
    name: '협업',
  })
  assert.equal(readCompetencyHint({}), null)
  assert.equal(readCompetencyHint({ competencyId: 'abc', competencyName: '협업' }), null)
  assert.equal(readCompetencyHint({ competencyId: '1' }), null)
  assert.equal(readCompetencyHint({ competencyId: ['1'], competencyName: ['a'] }), null)
})

test('proposalQuery 로 만든 쿼리를 readCompetencyHint 가 그대로 읽는다', () => {
  const q = proposalQuery(7, { id: 4, name: 'SQL' })
  assert.deepEqual(readCompetencyHint(q), { id: '4', name: 'SQL' })
})

test('이 역량 채우기는 GapRow 의 역량을 useJobGap.fill 로 넘긴다', () => {
  assert.match(read('../src/components/posting/GapRow.vue'), /\$emit\('fill', item\)/)
  const gap = read('../src/features/posting/composables/useJobGap.ts')
  assert.match(gap, /function fill\(item: GapItem\)/)
  assert.match(gap, /proposalQuery\(id\.value/)
})

// --- 8. 분석에 필요한 최소 기록 수 ---
test('분석 최소 기록 수가 서버 값과 같다', () => {
  assert.equal(MIN_EXPERIENCES, 2)
  assert.equal(MIN_PREFERENCE_DAYS, 2)
  const java = new URL(
    '../../backend/src/main/java/com/ssafy/jobslab/domain/analysis/service/AnalysisCalculator.java',
    import.meta.url,
  )
  if (!existsSync(java)) return
  const src = readFileSync(java, 'utf8')
  assert.match(src, new RegExp(`MIN_EXPERIENCES = ${MIN_EXPERIENCES};`))
  assert.match(src, new RegExp(`MIN_PREFERENCE_DAYS = ${MIN_PREFERENCE_DAYS};`))
})

test('체크인 저장 안내는 필요한 기록 수를 말한다', () => {
  assert.match(ANALYSIS_NEEDS_HINT, /경험 2건/)
  assert.match(ANALYSIS_NEEDS_HINT, /체크인 2일/)
  assert.match(read('../src/features/experience/components/CheckinPanel.vue'), /ANALYSIS_NEEDS_HINT/)
})

// --- 5. 제안 화면으로 가는 링크는 요청 버튼과 이름이 다르다 ---
test('제안 화면으로 가기만 하는 링크 글자가 요청 버튼 "AI 제안 받기"와 겹치지 않는다', () => {
  for (const file of [
    '../src/components/analysis/BriefingCard.vue',
    '../src/views/record/ExperimentCompareView.vue',
    '../src/views/record/ExperimentListView.vue',
    '../src/features/home/components/HomeExperimentCard.vue',
    '../src/features/home/components/HomeProgressCard.vue',
  ]) {
    const src = read(file)
    assert.doesNotMatch(src, />\s*AI 제안 받기/, file)
    assert.match(src, /실험 제안으로/, file)
  }
})

// --- 7. 공고 상세의 경험 공백 링크는 직무 기준임을 말한다 ---
test('공고 상세 경험 공백 링크 글자가 직무 전체 기준이라고 말한다', () => {
  assert.match(read('../src/components/posting/PostingActions.vue'), /직무 전체 경험 공백 보기/)
})

// --- 9. 임시저장됨 줄 자리를 미리 잡아 폼이 밀리지 않는다 ---
test('회고 화면은 임시저장됨 줄을 항상 있는 고정 높이 칸 안에 둔다', () => {
  const view = read('../src/views/record/ExperimentRetroView.vue')
  assert.match(
    view,
    /<div class="flex min-h-4.5 justify-end">\s*<DraftSavedStatus :saved-at="retro\.draftSavedAt\.value" \/>\s*<\/div>/,
  )
})
