import assert from 'node:assert/strict'
import test from 'node:test'
import {
  experienceFilterChips,
  panelFilterCount,
  roleOptions,
  withoutChip,
} from '../src/features/experience/experienceFilterChips.ts'

const options = {
  types: [
    { value: 'CLASS', label: '수업' },
    { value: 'PROJECT', label: '프로젝트' },
  ],
  competencies: [{ id: 7, name: 'REST API' }],
  roles: [{ id: 1, name: '백엔드' }],
}
const base = { from: '', to: '', type: '', competencyId: '', jobRoleId: '', keyword: '' }

test('조건이 없으면 칩도 없다', () => {
  assert.deepEqual(experienceFilterChips(base, options), [])
})

test('기간은 한 칩, 한쪽만 있으면 부터·까지', () => {
  assert.deepEqual(
    experienceFilterChips({ ...base, from: '2026-12-01', to: '2026-12-31' }, options),
    [{ key: 'period', text: '2026-12-01 ~ 2026-12-31' }],
  )
  assert.equal(
    experienceFilterChips({ ...base, from: '2026-12-01' }, options)[0].text,
    '2026-12-01부터',
  )
  assert.equal(
    experienceFilterChips({ ...base, to: '2026-12-31' }, options)[0].text,
    '2026-12-31까지',
  )
})

test('종류·역량은 이름으로, 모르는 값은 대체 글자로', () => {
  const chips = experienceFilterChips({ ...base, type: 'PROJECT', competencyId: '7' }, options)
  assert.deepEqual(
    chips.map((c) => c.text),
    ['프로젝트', '역량: REST API'],
  )
  assert.equal(
    experienceFilterChips({ ...base, competencyId: '99' }, options)[0].text,
    '역량: 선택한 역량',
  )
})

test('withoutChip: 기간은 두 칸을 함께 지우고 원본은 그대로', () => {
  const filters = { from: 'a', to: 'b', type: 'CLASS', competencyId: '7' }
  assert.deepEqual(withoutChip(filters, 'period'), {
    from: '',
    to: '',
    type: 'CLASS',
    competencyId: '7',
  })
  assert.deepEqual(withoutChip(filters, 'type'), {
    from: 'a',
    to: 'b',
    type: '',
    competencyId: '7',
  })
  assert.equal(filters.type, 'CLASS')
})

test('검색어·직무 칩은 맨 앞이고, 깔때기 수에는 검색어만 넣지 않는다', () => {
  const chips = experienceFilterChips(
    { ...base, keyword: '주문', jobRoleId: '1', type: 'CLASS' },
    options,
  )
  assert.deepEqual(
    chips.map((c) => c.text),
    ['검색: "주문"', '직무: 백엔드', '수업'],
  )
  assert.equal(panelFilterCount(chips), 2)
  assert.equal(
    experienceFilterChips({ ...base, jobRoleId: '9' }, options)[0].text,
    '직무: 선택한 직무',
  )
})

test('직무 칩은 BE·FE·DE·QA·ALL 이고 전체 이름을 함께 가진다', () => {
  const names = ['백엔드', '프론트엔드', '데이터 엔지니어링', 'QA', '보안']
  const result = roleOptions(names.map((name, i) => ({ id: i + 1, name })))
  assert.deepEqual(
    result.map((o) => o.label),
    ['BE', 'FE', 'DE', 'QA', '보안', 'ALL'],
  )
  assert.equal(result[2].fullLabel, '데이터 엔지니어링')
  assert.deepEqual(result.at(-1), { value: '', label: 'ALL', fullLabel: '전체' })
})
