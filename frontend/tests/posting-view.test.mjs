import test from 'node:test'
import assert from 'node:assert/strict'
import { conditionChips, requirementGroups } from '../src/features/posting/postingView.ts'
import { addDays, dayTitle, monthTitle, monthWeeks, shiftMonth } from '../src/utils/calendar.ts'

const filters = (patch = {}) => ({
  keyword: '',
  jobRoleId: '',
  skillId: '',
  skillName: '',
  requirementType: '',
  competencyId: '',
  competencyName: '',
  career: '',
  gapOnly: false,
  includeExpired: false,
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
      skillId: '3',
      skillName: 'Java',
      requirementType: 'REQUIRED',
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
    filters({ skillId: '3', skillName: 'SQL', requirementType: 'PREFERRED' }),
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
