import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  filtersToQuery,
  hasFilters,
  parseFilters,
  POSTING_KEYWORD_MAX,
} from '../src/features/admin/adminPostingFilters.ts'
import { handleAdminRequest } from '../src/api/mock/admin.js'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const list = (params) =>
  handleAdminRequest({ method: 'get', url: '/admin/postings', params, isAdmin: true, loggedIn: true })

test('주소 쿼리를 필터로 읽고, 알 수 없는 값은 조건 없음으로 본다', () => {
  assert.deepEqual(parseFilters({}), { keyword: '', jobRoleId: null, deadlineStatus: '', extractStatus: '' })
  assert.deepEqual(parseFilters({ keyword: ' 백엔드 ', jobRoleId: '2', deadlineStatus: 'ALWAYS' }), {
    keyword: '백엔드',
    jobRoleId: 2,
    deadlineStatus: 'ALWAYS',
    extractStatus: '',
  })
  const odd = parseFilters({ jobRoleId: 'abc', deadlineStatus: 'SOON', keyword: ['a'] })
  assert.deepEqual(odd, { keyword: '', jobRoleId: null, deadlineStatus: '', extractStatus: '' })
  assert.equal(parseFilters({ jobRoleId: '-3' }).jobRoleId, null)
  assert.equal(parseFilters({ keyword: 'a'.repeat(200) }).keyword.length, POSTING_KEYWORD_MAX)
})

test('필터를 주소 쿼리로 바꿀 때 비어 있는 조건은 뺀다', () => {
  assert.deepEqual(filtersToQuery({ keyword: '', jobRoleId: null, deadlineStatus: '', extractStatus: '' }), {})
  assert.deepEqual(filtersToQuery({ keyword: 'a', jobRoleId: 3, deadlineStatus: 'OPEN', extractStatus: 'FAILED' }), {
    keyword: 'a',
    jobRoleId: '3',
    deadlineStatus: 'OPEN',
    extractStatus: 'FAILED',
  })
  assert.equal(hasFilters({ keyword: '', jobRoleId: null, deadlineStatus: '', extractStatus: '' }), false)
  assert.equal(hasFilters({ keyword: '', jobRoleId: null, deadlineStatus: 'CLOSED', extractStatus: '' }), true)
})

test('mock 목록: 조건이 없으면 전체, 있으면 서버와 같은 규칙으로 거른다', () => {
  const all = list({}).data
  assert.equal(all.totalElements, 4)
  assert.equal(list({ keyword: '모노' }).data.totalElements, 1)
  assert.equal(list({ keyword: 'qa' }).data.content[0].title, 'QA 엔지니어')
  assert.equal(list({ jobRoleId: 1 }).data.totalElements, 2)
  assert.equal(list({ deadlineStatus: 'ALWAYS' }).data.totalElements, 0)
  assert.equal(list({ deadlineStatus: 'SOON' }).status, 400)
})

test('목록 화면: 검색·필터 컴포넌트가 연결되고 빈 결과 안내가 있다', () => {
  const view = read('src/views/admin/AdminPostingView.vue')
  assert.match(view, /<AdminPostingFilters/)
  assert.match(view, /조건에 맞는 공고가 없어요/)
  assert.match(read('src/api/adminPostings.ts'), /params\.deadlineStatus = filters\.deadlineStatus/)
})

test('목록 조회는 마지막 요청의 응답만 반영한다(필터를 바꾸는 중 늦게 온 이전 응답 무시)', () => {
  const src = read('src/features/admin/composables/useAdminPostings.ts')
  const body = src.slice(src.indexOf('async function load('), src.indexOf('async function loadRoles()'))
  assert.match(body, /const seq = \+\+loadSeq/)
  const guard = body.indexOf('if (seq !== loadSeq) return')
  assert.ok(guard > 0 && guard < body.indexOf('items.value = data.content'), '응답을 목록에 넣기 전에 요청 번호를 확인한다')
  assert.match(body, /if \(seq === loadSeq\) error\.value = /)
  assert.match(body, /if \(seq === loadSeq\) loading\.value = false/)
})

test('추출 상태 조건: 추출 전은 평가용을 빼고, 모르는 값은 조건 없음(주소)·400(서버)이다', () => {
  assert.equal(parseFilters({ extractStatus: 'FAILED' }).extractStatus, 'FAILED')
  assert.equal(parseFilters({ extractStatus: 'SOON' }).extractStatus, '')
  assert.equal(list({ extractStatus: 'FAILED' }).data.totalElements, 1)
  assert.equal(list({ extractStatus: 'RUNNING' }).data.totalElements, 2)
  assert.equal(list({ extractStatus: 'SOON' }).status, 400)
})
