import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { COMPARE_SOURCE_NOTE } from '../src/api/jobCompare.ts'
import {
  GUEST_COMPARE_SAMPLE_RAW,
  guestCompareSample,
} from '../src/features/jobCompare/jobCompareSample.ts'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('샘플: 직무 두 개와 관점 3개를 현재 화면 모양으로 읽는다', () => {
  const sample = guestCompareSample()
  assert.ok(sample)
  assert.deepEqual([sample.roles.a.name, sample.roles.b.name], ['데이터 엔지니어링', 'QA'])
  assert.deepEqual(
    sample.items.map((i) => i.aspect),
    ['WORK', 'COMPETENCY', 'POSTING'],
  )
  assert.match(sample.summary, /데이터 파이프라인/)
})

test('샘플: 문장마다 근거 칩이 있고 NCS 칩은 원문을 가진다', () => {
  const sample = guestCompareSample()
  for (const item of sample.items) {
    for (const side of [item.a, item.b]) {
      assert.ok(side.text.length > 0)
      assert.ok(side.chips.length >= 1)
      for (const chip of side.chips) assert.ok(chip.text.length > 0)
    }
  }
  const work = sample.items[0]
  assert.deepEqual(
    work.a.chips.map((c) => c.id),
    ['NCS-13', 'NCS-14', 'NCS-15'],
  )
  assert.deepEqual(
    work.b.chips.map((c) => c.id),
    ['NCS-19', 'NCS-20', 'NCS-21'],
  )
  assert.equal(work.a.chips[0].type, 'NCS')
})

test('샘플: 기준선과 불확실한 점은 검토표에 없어 비워 둔다', () => {
  const sample = guestCompareSample()
  assert.deepEqual(sample.baseline.a, [])
  assert.deepEqual(sample.baseline.b, [])
  assert.deepEqual(sample.uncertainties, [])
})

test('샘플: 개인 이름·이메일·작업 ID 같은 값이 없다', () => {
  const json = JSON.stringify(GUEST_COMPARE_SAMPLE_RAW)
  assert.doesNotMatch(json, /@|wt15|jobId|작업 ?4[0-9]/)
})

test('비회원 화면: 잠금 카드 아래에 샘플을 두고, 로그인 사용자 분기에는 샘플이 없다', () => {
  const view = read('../src/features/jobCompare/components/JobCompareAi.vue')
  const guest = view.indexOf('v-if="!auth.isLoggedIn"')
  assert.ok(guest > 0)
  assert.ok(view.indexOf('로그인하면 쓸 수 있어요') > guest)
  const sample = view.indexOf('<CompareGuestSample')
  assert.ok(sample > guest)
  // 샘플은 비회원 분기 한 곳에서만 쓰고, 그 뒤(회원 결과)에는 없다
  assert.equal(view.split('<CompareGuestSample').length - 1, 1)
  assert.ok(sample < view.indexOf('<CompareProblem'))
})

test('샘플 구역: 안내·로그인 버튼이 있고 다시 받기·저장·직무 고르기 동작은 없다', () => {
  const src = read('../src/features/jobCompare/components/CompareGuestSample.vue')
  assert.match(src, /샘플이에요\. 로그인하면 내가 고른 두 직무로 받을 수 있어요\./)
  assert.match(src, /:to="loginTarget"/)
  const template = src.slice(src.indexOf('<template>'))
  assert.doesNotMatch(template, /다시 받기|저장|@click|CompareBaseline/)
  assert.doesNotMatch(src, /useJobCompare|useAiJob|request\(/)
  assert.match(src, /COMPARE_SOURCE_NOTE/)
  assert.match(COMPARE_SOURCE_NOTE, /NCS/)
  assert.match(src, /CompareEvidenceModal/)
})
