import test from 'node:test'
import assert from 'node:assert/strict'
import {
  addSkill,
  conditionChips,
  parseSkills,
  removeSkill,
  requirementGroups,
} from '../src/features/posting/postingView.ts'
import { addDays, dayTitle, monthTitle, monthWeeks, shiftMonth } from '../src/utils/calendar.ts'

const filters = (patch = {}) => ({
  keyword: '',
  jobRoleId: '',
  skills: [],
  skillId: '',
  skillName: '',
  requirementType: [],
  competencyId: '',
  competencyName: '',
  career: '',
  gapOnly: false,
  includeExpired: false,
  alwaysOpen: false,
  sort: 'deadline',
  ...patch,
})
const roles = [{ id: 1, name: '백엔드' }]

test('조건이 없으면 칩이 없다', () => {
  assert.deepEqual(conditionChips(filters(), roles), [])
})

test('직무·기술(필수)·경력·검색어가 칩이 된다', () => {
  const chips = conditionChips(
    filters({
      jobRoleId: '1',
      skills: [{ id: '3', name: 'Java' }],
      skillId: '3',
      skillName: 'Java',
      requirementType: ['REQUIRED'],
      career: 'NEWCOMER',
      keyword: '서버',
    }),
    roles,
  )
  assert.deepEqual(
    chips.map((c) => c.text),
    ['"서버"', '백엔드', 'Java 필수', '신입'],
  )
})

test('우대만을 켜면 기술 칩에 우대가 붙는다', () => {
  const [chip] = conditionChips(
    filters({
      skills: [{ id: '3', name: 'SQL' }],
      skillId: '3',
      skillName: 'SQL',
      requirementType: ['PREFERRED'],
    }),
    roles,
  )
  assert.equal(chip.text, 'SQL 우대')
})

test('요구 역량은 필수 → 우대 → 요구 순으로 묶고 max 개까지만 보여 준다', () => {
  const req = (name, requirementType) => ({ id: name, name, requirementType })
  const groups = requirementGroups(
    [
      req('A', 'PREFERRED'),
      req('B', 'REQUIRED'),
      req('C', 'REQUIRED'),
      req('D', 'REQUIRED'),
      req('E', 'REQUIRED'),
      req('F', 'UNSPECIFIED'),
    ],
    3,
  )
  assert.deepEqual(
    groups.map((g) => [g.label, g.names, g.rest]),
    [
      ['필수', ['B', 'C', 'D'], 1],
      ['우대', ['A'], 0],
      ['요구', ['F'], 0],
    ],
  )
})

test('월간 달력은 월요일부터 시작하고 7칸씩 채운다', () => {
  const weeks = monthWeeks('2026-12') // 2026-12-01 은 화요일
  assert.equal(weeks[0][0], null)
  assert.equal(weeks[0][1], '2026-12-01')
  assert.equal(weeks.flat().filter(Boolean).length, 31)
  assert.ok(weeks.every((w) => w.length === 7))
  assert.equal(weeks.length, 5)
})

test('달 이동·날짜 더하기·제목', () => {
  assert.equal(shiftMonth('2026-12', 1), '2027-01')
  assert.equal(shiftMonth('2026-01', -1), '2025-12')
  assert.equal(addDays('2026-12-30', 3), '2027-01-02')
  assert.equal(addDays('2026-03-01', -1), '2026-02-28')
  assert.equal(monthTitle('2026-12'), '2026년 12월')
  assert.equal(dayTitle('2026-12-07'), '12월 7일')
})

test('기술을 여러 개 고르면 칩이 하나씩 생기고 필수 표시는 기술마다 붙는다', () => {
  const chips = conditionChips(
    filters({
      skills: [
        { id: '3', name: 'Java' },
        { id: '5', name: 'SQL' },
      ],
      skillId: '3',
      skillName: 'Java',
      requirementType: ['REQUIRED'],
    }),
    roles,
  )
  assert.deepEqual(
    chips.map((c) => c.text),
    ['Java 필수', 'SQL 필수'],
  )
})

test('주소의 skillId·skillName 반복 키를 칩 목록으로 읽는다', () => {
  assert.deepEqual(parseSkills(['3', '5'], ['Java', 'SQL']), [
    { id: '3', name: 'Java' },
    { id: '5', name: 'SQL' },
  ])
  // 한 개는 문자열로 온다. 옛 링크(?skillId=3&skillName=Java)도 그대로 읽는다.
  assert.deepEqual(parseSkills('3', 'Java'), [{ id: '3', name: 'Java' }])
  assert.deepEqual(parseSkills(undefined, undefined), [])
})

test('숫자가 아니거나 같은 id 인 기술은 버리고 최대 5개까지만 받는다', () => {
  assert.deepEqual(parseSkills(['x', '3', '3'], ['a', 'Java', 'Java2']), [
    { id: '3', name: 'Java' },
  ])
  const many = parseSkills(['1', '2', '3', '4', '5', '6'], [])
  assert.equal(many.length, 5)
})

test('기술 더하기는 중복과 한도를 막고, 빼기는 그 기술만 지운다', () => {
  const java = { id: '3', name: 'Java' }
  const sql = { id: '5', name: 'SQL' }
  assert.deepEqual(addSkill([java], sql), [java, sql])
  assert.deepEqual(addSkill([java], java), [java])
  const full = parseSkills(['1', '2', '3', '4', '5'], [])
  assert.equal(addSkill(full, sql), full)
  assert.deepEqual(removeSkill([java, sql], '3'), [sql])
})

test('chipRemovalPatch: 칩 종류별로 지울 쿼리 키를 돌려주고 기술 칩은 null', async () => {
  const { chipRemovalPatch } = await import('../src/features/posting/postingView.ts')
  assert.deepEqual(chipRemovalPatch('keyword'), { keyword: '' })
  assert.deepEqual(chipRemovalPatch('role'), { jobRoleId: '' })
  assert.deepEqual(chipRemovalPatch('competency'), { competencyId: '', competencyName: '' })
  assert.deepEqual(chipRemovalPatch('career'), { career: '' })
  assert.deepEqual(chipRemovalPatch('gap'), { gapOnly: '' })
  assert.deepEqual(chipRemovalPatch('expired'), { includeExpired: '' })
  assert.equal(chipRemovalPatch('skill-3'), null)
})

test('clearAllChipsPatch: 보이는 칩을 모두 지우되 정렬은 건드리지 않는다', async () => {
  const { clearAllChipsPatch } = await import('../src/features/posting/postingView.ts')
  const patch = clearAllChipsPatch([
    { key: 'keyword', text: '"a"' },
    { key: 'skill-1', text: 'Java' },
    { key: 'skill-2', text: 'SQL' },
    { key: 'career', text: '신입' },
  ])
  assert.deepEqual(patch, {
    keyword: '',
    skillId: [],
    skillName: [],
    requirementType: [],
    career: '',
  })
  assert.equal('sort' in patch, false)
  assert.deepEqual(clearAllChipsPatch([]), {})
})

test('필수와 우대를 함께 고르면 기술 칩에 둘 다 붙는다', () => {
  const [chip] = conditionChips(
    filters({
      skills: [{ id: '3', name: 'Java' }],
      skillId: '3',
      skillName: 'Java',
      requirementType: ['REQUIRED', 'PREFERRED'],
    }),
    roles,
  )
  assert.equal(chip.text, 'Java 필수·우대')
})

// 12/21 QA 2차 5번: 상시채용 필터는 칩("상시채용")으로 보이고, 칩 ×·전체 해제에서 주소의 alwaysOpen 이 지워진다.
test('상시채용을 켜면 "상시채용" 칩이 생기고 칩 해제·전체 해제가 alwaysOpen 을 지운다', async () => {
  const { chipRemovalPatch, clearAllChipsPatch } = await import(
    '../src/features/posting/postingView.ts'
  )
  const chips = conditionChips(filters({ alwaysOpen: true }), roles)
  assert.deepEqual(chips, [{ key: 'always', text: '상시채용' }])
  assert.deepEqual(chipRemovalPatch('always'), { alwaysOpen: '' })
  assert.deepEqual(clearAllChipsPatch(chips), { alwaysOpen: '' })
  assert.deepEqual(conditionChips(filters({ alwaysOpen: false }), roles), [])
})

test('상시채용 체크 칸·주소 읽기·mock 필터가 연결돼 있다', async () => {
  const { readFileSync } = await import('node:fs')
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
  assert.match(
    read('../src/features/posting/composables/usePostingList.ts'),
    /alwaysOpen: one\(q\.alwaysOpen\) === 'true',/,
  )
  const panel = read('../src/components/posting/PostingFilterPanel.vue')
  assert.match(panel, /label="상시채용"[\s\S]*?\{ alwaysOpen: flag\(\$event\) \}/)
  assert.match(read('../src/api/mock/postings.js'), /\.filter\(\(p\) => !alwaysOpen \|\| !p\.expiresAt\)/)
})
