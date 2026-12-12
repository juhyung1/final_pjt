import assert from 'node:assert/strict'
import test from 'node:test'
import {
  BASELINE_EMPTY_NOTE,
  COMPARE_SOURCE_NOTE,
  chipsOf,
  evidenceSourceLabel,
  evidenceTypeLabel,
  normalizeJobCompare,
} from '../src/api/jobCompare.ts'
import { jobCompareResult } from '../src/api/mock/jobCompare.js'

const result = () => jobCompareResult({ a: 1, b: 2 })

test('결과: 직무 두 개와 관점 3개를 WORK·COMPETENCY·POSTING 순서로 읽는다', () => {
  const view = normalizeJobCompare(result())
  assert.deepEqual(view.roles, {
    a: { id: 1, name: '백엔드 개발자' },
    b: { id: 2, name: '프론트엔드 개발자' },
  })
  assert.deepEqual(
    view.items.map((i) => i.aspect),
    ['WORK', 'COMPETENCY', 'POSTING'],
  )
  assert.deepEqual(
    view.items.map((i) => i.label),
    ['하는 일', '필요한 역량', '공고가 요구하는 것'],
  )
  assert.match(view.summary, /백엔드 개발자는/)
  assert.equal(view.uncertainties.length, 1)
})

test('근거 칩은 evidence 맵의 원문과 이름을 가진다', () => {
  const view = normalizeJobCompare(result())
  const chip = view.items[0].a.chips[0]
  assert.equal(chip.id, 'NCS-11')
  assert.equal(chip.type, 'NCS')
  assert.equal(chip.title, '응용SW 기초 기술 활용')
  assert.match(chip.text, /프로그래밍 언어/)
  assert.equal(view.items[2].b.chips[0].type, 'REQ')
})

test('신입 기준선은 서버가 준 BASE 근거 목록이다', () => {
  const view = normalizeJobCompare(result())
  assert.equal(view.baseline.label, '신입 기준선')
  assert.deepEqual(
    view.baseline.a.map((c) => c.id),
    ['BASE-11', 'BASE-12', 'BASE-13'],
  )
  assert.ok(view.baseline.b.every((c) => c.type === 'BASE'))
})

test('상세 원문이 없는 QA 기준선도 실제 항목명이 있으면 표시한다', () => {
  const evidence = {
    'BASE-21': { type: 'BASE', title: '테스트 계획', text: '' },
    'BASE-22': { type: 'BASE', title: '', text: '' },
    'REQ-1': { type: 'REQ', title: 'Python', text: '' },
  }
  assert.deepEqual(chipsOf(['BASE-21', 'BASE-22', 'REQ-1'], evidence), [
    { id: 'BASE-21', type: 'BASE', title: '테스트 계획', text: '테스트 계획' },
  ])
})

test('evidence 맵에 없거나 원문이 빈 id 는 칩으로 만들지 않고, 같은 id 는 한 번만 둔다', () => {
  const evidence = {
    'NCS-1': { type: 'NCS', title: '제목', text: '원문' },
    'NCS-2': { type: 'NCS', title: '빈 원문', text: '  ' },
  }
  const chips = chipsOf(['NCS-1', 'NCS-1', 'NCS-2', 'NCS-9', '__proto__', 7], evidence)
  assert.deepEqual(
    chips.map((c) => c.id),
    ['NCS-1'],
  )
  assert.deepEqual(chipsOf(undefined, evidence), [])
  assert.deepEqual(chipsOf(['NCS-1'], null), [])
})

test('제목이 비면 근거 종류 이름으로 채우고, 모르는 종류는 직무 표준으로 본다', () => {
  const [chip] = chipsOf(['REQ-1'], { 'REQ-1': { type: 'REQ', title: '', text: '문장' } })
  assert.equal(chip.title, '공고 문장')
  const [other] = chipsOf(['X-1'], { 'X-1': { type: 'ETC', text: '문장' } })
  assert.equal(other.type, 'NCS')
  assert.equal(evidenceTypeLabel('BASE'), '기준선 항목')
  assert.equal(evidenceTypeLabel('ETC'), '근거')
})

test('summary 가 빠지면 빈 문자열, 순서가 섞여도 관점은 정해진 순서로 놓고 겹치면 먼저 온 것을 쓴다', () => {
  const raw = result()
  delete raw.summary
  raw.items = [raw.items[2], raw.items[0], { ...raw.items[0], label: '겹침' }, { aspect: 'ETC' }]
  const view = normalizeJobCompare(raw)
  assert.equal(view.summary, '')
  assert.deepEqual(
    view.items.map((i) => i.aspect),
    ['WORK', 'POSTING'],
  )
  assert.equal(view.items[0].label, '하는 일')
})

test('직무 두 개를 못 읽으면 null', () => {
  assert.equal(normalizeJobCompare(null), null)
  assert.equal(normalizeJobCompare({}), null)
  assert.equal(normalizeJobCompare({ jobRoles: [{ key: 'a', id: 1, name: 'x' }] }), null)
  assert.equal(
    normalizeJobCompare({
      jobRoles: [
        { key: 'a', name: 'x' },
        { key: 'b', id: 2 },
      ],
    }),
    null,
  )
})

test('직무 이름이 비면 직무 번호로 채운다', () => {
  const raw = result()
  raw.jobRoles = [
    { key: 'b', id: 2 },
    { key: 'a', id: 1, name: ' ' },
  ]
  const view = normalizeJobCompare(raw)
  assert.deepEqual(view.roles, { a: { id: 1, name: '직무 1' }, b: { id: 2, name: '직무 2' } })
})

test('같은 제목의 칩은 한 카드에서 먼저 온 것 하나로 합치고, 제목이 빈 칩은 합치지 않는다', () => {
  const evidence = {
    'NCS-1': { type: 'NCS', title: '빅데이터 처리시스템 개발', text: '직무 표준 원문' },
    'BASE-1': { type: 'BASE', title: '빅데이터 처리시스템 개발', text: '기준선 원문' },
    'BASE-2': { type: 'BASE', title: 'SQL', text: 'SQL 원문' },
    'REQ-1': { type: 'REQ', title: '', text: '문장 하나' },
    'REQ-2': { type: 'REQ', title: '', text: '문장 둘' },
  }
  const chips = chipsOf(['NCS-1', 'BASE-1', 'BASE-2', 'REQ-1', 'REQ-2'], evidence)
  assert.deepEqual(
    chips.map((c) => c.id),
    ['NCS-1', 'BASE-2', 'REQ-1', 'REQ-2'],
  )
})

test('근거 창 부제에는 출처가 들어가고, 결과 출처 한 줄과 빈 기준선 이유 문구가 있다', () => {
  assert.match(evidenceSourceLabel('NCS'), /한국산업인력공단 NCS \(공공데이터포털\)/)
  assert.match(evidenceSourceLabel('BASE'), /^기준선 항목/)
  assert.match(evidenceSourceLabel('REQ'), /^공고 문장/)
  assert.equal(evidenceSourceLabel('ETC'), '근거')
  assert.match(COMPARE_SOURCE_NOTE, /한국산업인력공단 NCS/)
  assert.match(COMPARE_SOURCE_NOTE, /AI가 썼어요/)
  assert.match(BASELINE_EMPTY_NOTE, /기준선이 아직 없는 직무/)
})
