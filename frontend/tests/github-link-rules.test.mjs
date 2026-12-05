import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  GITHUB_LINK_ERROR_MESSAGES,
  MAX_GITHUB_LINKS,
  MAX_GITHUB_URL_LENGTH,
  githubLinkErrorMessage,
  githubLinkLimitReached,
  hasGithubLink,
  linkKindLabel,
  linkLabel,
  normalizeGithubLink,
  parseGithubUrl,
  precheckGithubUrl,
  safeLinkHref,
} from '../src/api/githubLinkRules.js'

// GitHub 근거 링크의 주소 규칙(JL16a)이 서버(GithubLinkUrl.java)와 같은지, 미리 거르는 규칙이 서버 순서와 같은지 본다.
// 예시표는 백엔드 테스트(GithubLinkUrlTest)가 읽는 파일과 같다. 한쪽 규칙만 바뀌면 이 표에서 어긋나 실패한다.

const CASES = JSON.parse(
  readFileSync(
    new URL('../../backend/src/test/resources/github-url-cases.json', import.meta.url),
    'utf8',
  ),
)

test('예시표(서버와 공용): 받는 주소는 표의 정규화 결과와 같고 거부하는 주소는 모두 null', () => {
  const wrong = []
  let valid = 0
  let invalid = 0
  for (const c of CASES) {
    const parsed = parseGithubUrl(c.input)
    if (c.valid) {
      valid++
      const expected = {
        kind: c.kind,
        owner: c.owner,
        repo: c.repo,
        number: c.number,
        url: c.url,
      }
      if (JSON.stringify(parsed) !== JSON.stringify(expected)) {
        wrong.push(`${c.note}: ${JSON.stringify(c.input)} -> ${JSON.stringify(parsed)}`)
      }
    } else {
      invalid++
      if (parsed !== null) wrong.push(`${c.note}: 거부해야 하는데 받음 ${JSON.stringify(c.input)}`)
    }
  }
  assert.deepEqual(wrong, [])
  // 표를 잘못 읽어 아무것도 확인하지 못하고 통과하는 것을 막는다
  assert.ok(valid >= 20, `받는 예시 ${valid}건`)
  assert.ok(invalid >= 50, `거부 예시 ${invalid}건`)
})

test('정규화한 주소를 다시 넣어도 그대로이고 길이 상한 안이다', () => {
  for (const c of CASES.filter((x) => x.valid)) {
    const first = parseGithubUrl(c.input)
    assert.deepEqual(parseGithubUrl(first.url), first)
    assert.ok(first.url.length <= MAX_GITHUB_URL_LENGTH)
  }
})

test('문자열이 아닌 값은 거부한다', () => {
  for (const value of [undefined, null, 12, {}, [], true]) {
    assert.equal(parseGithubUrl(value), null)
  }
})

test('링크 글자: 저장소는 owner/repo, PR 은 owner/repo#번호', () => {
  assert.equal(
    linkLabel({ kind: 'REPO', owner: 'octo', repo: 'hello', number: null }),
    'octo/hello',
  )
  assert.equal(linkLabel({ kind: 'PR', owner: 'octo', repo: 'hello', number: 12 }), 'octo/hello#12')
  assert.equal(linkKindLabel('PR'), 'PR')
  assert.equal(linkKindLabel('REPO'), '저장소')
})

test('링크로 열 주소는 정규화한 GitHub 주소일 때만 쓰고 그 밖은 빈 문자열이다', () => {
  assert.equal(
    safeLinkHref({ url: 'https://github.com/octo/hello/pull/12' }),
    'https://github.com/octo/hello/pull/12',
  )
  for (const url of [
    'javascript:alert(1)',
    'http://github.com/octo/hello',
    'https://evil.example/octo/hello',
    'https://github.com/octo/hello/', // 정규화한 모양이 아니다
    'https://github.com/octo/hello?x=1',
    'HTTPS://github.com/octo/hello',
    '',
    undefined,
  ]) {
    assert.equal(safeLinkHref({ url }), '', String(url))
  }
  assert.equal(safeLinkHref(null), '')
})

test('서버 응답 정리: 모르는 종류는 저장소로, 번호는 PR 일 때만 둔다', () => {
  assert.deepEqual(
    normalizeGithubLink({ id: 1, kind: 'PR', owner: 'a', repo: 'b', number: 3, url: 'u' }),
    { id: 1, kind: 'PR', owner: 'a', repo: 'b', number: 3, url: 'u' },
  )
  const repo = normalizeGithubLink({ id: 2, kind: 'WHAT', owner: 'a', repo: 'b', number: 9 })
  assert.equal(repo.kind, 'REPO')
  assert.equal(repo.number, null)
  assert.equal(repo.url, '')
})

test('같은 주소인지는 대소문자를 구분하지 않고, 10개면 가득 찬 것이다', () => {
  const items = [{ url: 'https://github.com/Octo/Hello' }]
  assert.ok(hasGithubLink(items, 'https://github.com/octo/hello'))
  assert.ok(!hasGithubLink(items, 'https://github.com/octo/hello/pull/1'))
  const many = (n) => Array.from({ length: n }, (_, i) => ({ url: `https://github.com/o/r${i}` }))
  assert.equal(MAX_GITHUB_LINKS, 10)
  assert.equal(githubLinkLimitReached(many(9)), false)
  assert.equal(githubLinkLimitReached(many(10)), true)
  assert.equal(githubLinkLimitReached(), false)
})

test('미리 거르기: 서버와 같은 코드와 순서(필수값 → 형식 → 중복 → 한도)', () => {
  const full = Array.from({ length: 10 }, (_, i) => ({ url: `https://github.com/octo/r${i}` }))
  const code = (text, items) => precheckGithubUrl(text, items).code
  assert.equal(code('', []), 'VALIDATION_FAILED')
  assert.equal(code('   \n', []), 'VALIDATION_FAILED')
  assert.equal(code(undefined, []), 'VALIDATION_FAILED')
  assert.equal(code('http://github.com/octo/hello', []), 'INVALID_GITHUB_URL')
  assert.equal(code('https://github.com/octo/r3.git/', full), 'ALREADY_LINKED')
  assert.equal(code('HTTPS://GITHUB.COM/OCTO/R3', full), 'ALREADY_LINKED') // 가득 차도 중복이 먼저
  assert.equal(code('https://github.com/octo/new', full), 'LINK_LIMIT')
  const ok = precheckGithubUrl(' https://github.com/octo/new.git ', full.slice(0, 9))
  assert.equal(ok.ok, true)
  assert.equal(ok.parsed.url, 'https://github.com/octo/new')
  // 잘못된 주소는 가득 찬 목록에서도 한도가 아니라 형식 오류다
  assert.equal(code('nope', full), 'INVALID_GITHUB_URL')
})

test('오류 문구: 표에 있는 코드는 표대로, 없으면 서버 문구, 그것도 없으면 기본 문구', () => {
  for (const code of Object.keys(GITHUB_LINK_ERROR_MESSAGES)) {
    assert.equal(
      githubLinkErrorMessage({ code, message: '서버 문구' }),
      GITHUB_LINK_ERROR_MESSAGES[code],
    )
  }
  assert.equal(
    GITHUB_LINK_ERROR_MESSAGES.INVALID_GITHUB_URL,
    'GitHub 저장소 또는 PR 주소만 붙일 수 있어요',
  )
  assert.equal(GITHUB_LINK_ERROR_MESSAGES.ALREADY_LINKED, '이미 붙인 링크예요')
  assert.equal(GITHUB_LINK_ERROR_MESSAGES.LINK_LIMIT, '링크는 10개까지예요')
  assert.equal(githubLinkErrorMessage({ code: 'SOMETHING', message: '서버 문구' }), '서버 문구')
  assert.equal(githubLinkErrorMessage({ code: 'SOMETHING' }), '요청을 처리하지 못했어요.')
  assert.equal(githubLinkErrorMessage(null), '요청을 처리하지 못했어요.')
})
