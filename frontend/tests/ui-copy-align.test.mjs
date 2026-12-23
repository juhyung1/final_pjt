import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

// 화면 문구 정리안(12/09) 반영 확인: 용어 통일표의 핵심 문구가 코드에 있고, 옛 문구가 보이는 글자로 남지 않았는지 본다.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('참여 수준 라벨은 숫자와 서술형으로 쓴다', () => {
  const src = read('src/api/experiences.ts')
  assert.match(src, /label: '도움을 받아 했어요'/)
  assert.match(src, /label: '혼자 했어요'/)
  assert.match(src, /label: `\$\{l\.value\} · \$\{l\.label\}`/)
})

test('4분면 라벨은 정리안 문구다', () => {
  const src = read('src/api/analyses.ts')
  for (const label of ['다시 해 볼 만해요', '더 해 보고 판단', '지금은 아니에요']) {
    assert.ok(src.includes(`label: '${label}'`), label)
  }
  assert.match(src, /STALE: \{ label: '다시 분석 필요'/)
})

test('표로 보기 카드는 접근성 설명을 화면에 보이지 않고 aria-label 로만 둔다', () => {
  const src = read('src/components/analysis/ScoreTable.vue')
  assert.ok(!src.includes('화면 읽기 프로그램용'))
  assert.match(src, /aria-label="직무별 분석 점수/)
})

test('화면에 보이는 문구에 옛 용어가 남지 않았다', () => {
  const visible = [
    'src/components/analysis/AnalysisStatusNotices.vue',
    'src/features/experience/components/CheckinModal.vue',
    'src/features/experience/components/ExperienceCheckinFields.vue',
    'src/features/experience/components/ExperienceCheckoutSection.vue',
    'src/views/record/ExperienceDetailView.vue',
    'src/views/record/ProgressView.vue',
    'src/components/experiment/ExperimentProgressCard.vue',
    'src/components/experiment/ExperimentRetroCard.vue',
  ]
  for (const path of visible) {
    const src = read(path)
    for (const old of ['오래됨', '무효', '재분석', '작업 선호']) {
      assert.ok(!src.includes(old), `${path}: ${old}`)
    }
  }
})
