import test from 'node:test'
import assert from 'node:assert/strict'
import axios from 'axios'
import { toPostingParams } from '../src/features/posting/postingView.ts'
import { REPEAT_ARRAY_PARAMS } from '../src/utils/cleanParams.ts'
import { hasAllSkills, parseSkillFilter } from '../src/api/mock/postingFilter.js'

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
const java = { id: '3', name: 'Java' }
const sql = { id: '5', name: 'SQL' }

test('기술을 모두 skillId 배열로 보내고 우대만도 그대로 보낸다', () => {
  const params = toPostingParams(
    filters({ skills: [java, sql], skillId: '3', requirementType: ['PREFERRED'] }),
    0,
    10,
  )
  assert.deepEqual(params.skillId, ['3', '5'])
  assert.deepEqual(params.requirementType, ['PREFERRED'])
  assert.equal(params.sort, undefined)
  assert.equal(params.gapOnly, undefined)
})

test('기술이 없으면 skillId 도 requirementType 도 보내지 않는다', () => {
  const params = toPostingParams(filters({ requirementType: ['REQUIRED'] }), 0, 10)
  assert.equal(params.skillId, undefined)
  assert.equal(params.requirementType, undefined)
})

test('쿼리 문자열은 skillId 를 반복해 쓴다(skillId[] 가 아니다)', () => {
  const params = toPostingParams(
    filters({ skills: [java, sql], skillId: '3', requirementType: ['REQUIRED'], career: 'NEWCOMER' }),
    1,
    10,
  )
  const clean = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== undefined),
  )
  const uri = axios.getUri({
    url: '/postings',
    params: clean,
    paramsSerializer: REPEAT_ARRAY_PARAMS,
  })
  assert.match(uri, /skillId=3&skillId=5/)
  assert.doesNotMatch(uri, /%5B|\[/)
  assert.match(uri, /requirementType=REQUIRED/)
})

const req = (skillId, requirementType) => ({ skillId, requirementType })

test('mock: 기술 여러 개는 모두 요구하는 공고만 남긴다', () => {
  const both = [req(3, ['REQUIRED']), req(5, 'PREFERRED')]
  const onlyJava = [req(3, 'REQUIRED')]
  assert.equal(hasAllSkills(both, [3, 5], []), true)
  assert.equal(hasAllSkills(onlyJava, [3, 5], []), false)
  assert.equal(hasAllSkills(onlyJava, [3], []), true)
  assert.equal(hasAllSkills(onlyJava, [], []), true)
})

test('mock: 우대만·필수만은 기술마다 그 기술의 요구 종류에 적용한다', () => {
  const both = [req(3, ['REQUIRED']), req(5, 'PREFERRED')]
  assert.equal(hasAllSkills(both, [5], ['PREFERRED']), true)
  assert.equal(hasAllSkills(both, [3], ['PREFERRED']), false)
  assert.equal(hasAllSkills(both, [3, 5], ['PREFERRED']), false)
  assert.equal(hasAllSkills(both, [3, 5], ['REQUIRED']), false)
  assert.equal(hasAllSkills([req(3, 'PREFERRED'), req(5, 'PREFERRED')], [3, 5], ['PREFERRED']), true)
})

test('mock: skillId 는 반복·쉼표·한 개를 받고 같은 id 는 하나로 센다', () => {
  assert.deepEqual(parseSkillFilter({ skillId: ['3', '5'] }).skillIds, [3, 5])
  assert.deepEqual(parseSkillFilter({ skillId: '3,5' }).skillIds, [3, 5])
  assert.deepEqual(parseSkillFilter({ skillId: '3' }).skillIds, [3])
  assert.deepEqual(parseSkillFilter({ skillId: ['3', '3'] }).skillIds, [3])
  assert.deepEqual(parseSkillFilter({}).skillIds, [])
  assert.deepEqual(parseSkillFilter({ skillId: '' }).skillIds, [])
})

test('mock: requirementType 은 REQUIRED·PREFERRED 만 거르고 ANY·생략은 거르지 않는다', () => {
  assert.deepEqual(parseSkillFilter({ requirementType: 'PREFERRED' }).typesOnly, ['PREFERRED'])
  assert.deepEqual(parseSkillFilter({ requirementType: 'REQUIRED' }).typesOnly, ['REQUIRED'])
  assert.deepEqual(parseSkillFilter({ requirementType: 'ANY' }).typesOnly, [])
  assert.deepEqual(parseSkillFilter({}).typesOnly, [])
})

test('mock: 기술 열한 개와 모르는 종류는 서버처럼 400 코드를 낸다', () => {
  const eleven = Array.from({ length: 11 }, (_, i) => String(i + 1))
  assert.equal(parseSkillFilter({ skillId: eleven }).error.code, 'TOO_MANY_SKILLS')
  assert.equal(parseSkillFilter({ skillId: eleven.slice(0, 10) }).error, undefined)
  assert.equal(parseSkillFilter({ skillId: Array(11).fill('1') }).error, undefined)
  assert.equal(
    parseSkillFilter({ requirementType: 'UNSPECIFIED' }).error.code,
    'INVALID_REQUIREMENT_TYPE',
  )
})

test('필수와 우대를 함께 고르면 반복 키로 보내고 mock 도 둘 다 받는다', () => {
  const params = toPostingParams(
    filters({ skills: [java], skillId: '3', requirementType: ['REQUIRED', 'PREFERRED'] }),
    0,
    10,
  )
  assert.deepEqual(params.requirementType, ['REQUIRED', 'PREFERRED'])
  assert.deepEqual(parseSkillFilter({ requirementType: ['REQUIRED', 'PREFERRED'] }).typesOnly, [
    'REQUIRED',
    'PREFERRED',
  ])
  assert.deepEqual(parseSkillFilter({ requirementType: 'REQUIRED,PREFERRED' }).typesOnly, [
    'REQUIRED',
    'PREFERRED',
  ])
  assert.equal(parseSkillFilter({ requirementType: ['REQUIRED', 'X'] }).error.code, 'INVALID_REQUIREMENT_TYPE')
  const rows = [req(3, 'REQUIRED'), req(5, 'PREFERRED'), req(7, 'UNSPECIFIED')]
  assert.equal(hasAllSkills(rows, [3, 5], ['REQUIRED', 'PREFERRED']), true)
  assert.equal(hasAllSkills(rows, [7], ['REQUIRED', 'PREFERRED']), false)
})

// 12/21 QA 2차 5번: 공고 검색 필터에 상시채용(마감일 없음)을 더했다. 주소 쿼리 alwaysOpen=true, 서버 파라미터도 alwaysOpen.
test('상시채용은 켰을 때만 alwaysOpen=true 로 보내고 끄면 보내지 않는다', () => {
  assert.equal(toPostingParams(filters({ alwaysOpen: true }), 0, 10).alwaysOpen, true)
  assert.equal(toPostingParams(filters({ alwaysOpen: false }), 0, 10).alwaysOpen, undefined)
  assert.equal(toPostingParams(filters(), 0, 10).alwaysOpen, undefined)
})
