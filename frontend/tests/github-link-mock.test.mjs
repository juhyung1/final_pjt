import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createGithubLinkStore } from '../src/api/mock/githubLinkStore.js'

// GitHub 근거 링크 mock 이 서버(GithubLinkService)와 같은 규칙으로 답하는지 본다.
// 사용자: 2(주인) · 3(다른 회원). 경험 5·6 은 2 의 것, 7 은 3 의 것, 99 는 없다.

const ME = 2
const OTHER = 3
const owners = { 5: ME, 6: ME, 7: OTHER }
const CASES = JSON.parse(
  readFileSync(
    new URL('../../backend/src/test/resources/github-url-cases.json', import.meta.url),
    'utf8',
  ),
)

function makeStore() {
  const store = createGithubLinkStore({
    ownsExperience: (experienceId, userId) => owners[experienceId] === userId,
  })
  const call = (userId, method, url, body = {}) => store.handle({ method, url, body, userId })
  const add = (userId, experience, url) =>
    call(userId, 'post', `/experiences/${experience}/github-links`, { url })
  const list = (userId, experience) =>
    call(userId, 'get', `/experiences/${experience}/github-links`)
  return { call, add, list }
}

const REPO = 'https://github.com/octo/hello'
const PR = 'https://github.com/octo/hello/pull/12'

test('붙이기는 201 과 키 여섯 개뿐인 링크 한 건을 주고 정규화한 주소를 저장한다', () => {
  const { add, list } = makeStore()
  const res = add(ME, 5, '  HTTPS://GitHub.com/octo/hello.git/?tab=readme#top \n')
  assert.equal(res.status, 201)
  assert.deepEqual(Object.keys(res.data).sort(), ['id', 'kind', 'number', 'owner', 'repo', 'url'])
  assert.equal(res.data.url, REPO)
  assert.equal(res.data.kind, 'REPO')
  assert.equal(res.data.number, null)
  const pr = add(ME, 5, PR)
  assert.equal(pr.data.kind, 'PR')
  assert.equal(pr.data.number, 12)
  assert.deepEqual(
    list(ME, 5).data.items.map((i) => i.url),
    [REPO, PR],
    '붙인 순서',
  )
  assert.equal(JSON.stringify(list(ME, 5).data).includes('userId'), false)
})

test('목록은 경험마다 따로이고 비어 있으면 빈 배열', () => {
  const { add, list } = makeStore()
  assert.deepEqual(list(ME, 5).data, { items: [] })
  add(ME, 5, REPO)
  assert.equal(list(ME, 6).data.items.length, 0)
  assert.equal(add(ME, 6, REPO).status, 201) // 다른 경험에는 같은 주소를 붙일 수 있다
})

test('예시표(서버와 공용): 거부하는 주소는 400 이고 받는 주소는 표의 정규화 결과', () => {
  const { add, list } = makeStore()
  let experience = 1000
  for (const c of CASES) {
    if (c.input === null) continue
    if (c.valid) {
      owners[++experience] = ME
      const res = add(ME, experience, c.input)
      assert.equal(res.status, 201, c.note)
      assert.equal(res.data.url, c.url, c.note)
      assert.equal(res.data.kind, c.kind, c.note)
      assert.equal(res.data.number, c.number, c.note)
    } else {
      const res = add(ME, 5, c.input)
      const code = c.input.trim() === '' ? 'VALIDATION_FAILED' : 'INVALID_GITHUB_URL'
      assert.equal(res.status, 400, c.note)
      assert.equal(res.data.code, code, c.note)
    }
  }
  assert.equal(list(ME, 5).data.items.length, 0, '거부한 주소는 저장되지 않는다')
})

test('주소가 없거나 비어 있으면 400 VALIDATION_FAILED', () => {
  const { call } = makeStore()
  for (const body of [{}, { url: null }, { url: '' }, { url: '  ' }, undefined]) {
    const res = call(ME, 'post', '/experiences/5/github-links', body)
    assert.equal(res.status, 400)
    assert.equal(res.data.code, 'VALIDATION_FAILED')
  }
})

test('남의 경험·없는 경험은 404 EXPERIENCE_NOT_FOUND 이고 주소가 틀리면 남의 경험이어도 400', () => {
  const { add, list } = makeStore()
  for (const experience of [7, 99]) {
    assert.equal(add(ME, experience, REPO).data.code, 'EXPERIENCE_NOT_FOUND')
    assert.equal(list(ME, experience).status, 404)
  }
  assert.equal(add(ME, 7, 'nope').status, 400)
  assert.equal(list(OTHER, 7).status, 200)
})

test('같은 주소는 모양·대소문자가 달라도 409 ALREADY_LINKED 이고 저장소와 PR 은 다른 링크', () => {
  const { add, list } = makeStore()
  add(ME, 5, REPO)
  for (const variant of [
    REPO,
    `${REPO}/`,
    `${REPO}.git`,
    `${REPO}?tab=readme`,
    'HTTPS://GITHUB.COM/OCTO/HELLO',
  ]) {
    const res = add(ME, 5, variant)
    assert.equal(res.status, 409, variant)
    assert.equal(res.data.code, 'ALREADY_LINKED')
  }
  assert.equal(add(ME, 5, PR).status, 201)
  assert.equal(list(ME, 5).data.items.length, 2)
})

test('경험당 10개까지: 11번째는 409 LINK_LIMIT 이고 가득 차도 중복은 ALREADY_LINKED, 떼면 다시 붙는다', () => {
  const { add, call, list } = makeStore()
  const ids = []
  for (let i = 0; i < 10; i++) ids.push(add(ME, 5, `https://github.com/octo/r${i}`).data.id)
  const over = add(ME, 5, 'https://github.com/octo/r10')
  assert.equal(over.status, 409)
  assert.equal(over.data.code, 'LINK_LIMIT')
  assert.equal(add(ME, 5, 'https://github.com/octo/r3').data.code, 'ALREADY_LINKED')
  assert.equal(add(ME, 6, 'https://github.com/octo/r10').status, 201, '한도는 경험마다')
  assert.equal(call(ME, 'delete', `/github-links/${ids[0]}`).status, 204)
  assert.equal(add(ME, 5, 'https://github.com/octo/r10').status, 201)
  assert.equal(list(ME, 5).data.items.length, 10)
})

test('떼기는 204, 되풀이·남의 것·없는 것은 404 GITHUB_LINK_NOT_FOUND 이고 남의 것은 그대로 남는다', () => {
  const { add, call, list } = makeStore()
  const id = add(ME, 5, REPO).data.id
  const other = call(OTHER, 'delete', `/github-links/${id}`)
  assert.equal(other.status, 404)
  assert.equal(other.data.code, 'GITHUB_LINK_NOT_FOUND')
  assert.equal(list(ME, 5).data.items.length, 1)
  assert.equal(call(ME, 'delete', '/github-links/999').status, 404)
  assert.equal(call(ME, 'delete', `/github-links/${id}`).status, 204)
  assert.equal(call(ME, 'delete', `/github-links/${id}`).status, 404)
  assert.equal(list(ME, 5).data.items.length, 0)
})

test('비회원은 401 이고 다른 경로·메서드는 null (다른 mock 이 처리한다)', () => {
  const { call } = makeStore()
  for (const [method, url] of [
    ['get', '/experiences/5/github-links'],
    ['post', '/experiences/5/github-links'],
    ['delete', '/github-links/1'],
  ]) {
    assert.equal(call(null, method, url).status, 401)
    assert.equal(call(undefined, method, url).status, 401)
  }
  for (const [method, url] of [
    ['get', '/experiences/5'],
    ['get', '/experiences'],
    ['get', '/shares'],
    ['put', '/experiences/5/github-links'],
    ['delete', '/experiences/5/github-links'],
    ['get', '/github-links/1'],
  ]) {
    assert.equal(call(ME, method, url), null, `${method} ${url}`)
  }
})
