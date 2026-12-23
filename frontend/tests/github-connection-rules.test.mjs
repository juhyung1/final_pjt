import assert from 'node:assert/strict'
import test from 'node:test'
import {
  GITHUB_GENERIC_ERROR,
  GITHUB_MOCK_BAND,
  GITHUB_NOT_CONFIGURED_MESSAGE,
  GITHUB_PRIVACY_NOTE,
  connectedAtText,
  githubConnectionErrorMessage,
  hasResultQuery,
  navigationTarget,
  normalizeConnection,
  profileUrl,
  queryWithoutResult,
  resultBanner,
} from '../src/api/githubConnectionRules.ts'

// S-33 GitHub 연결 규칙(문구·쿼리 읽기·응답 정리·이동 판단)이 서버 계약과 맞는지 본다.

test('안내 문구는 로그인 이름만 저장하고 토큰·비공개 저장소는 다루지 않는다고 말한다', () => {
  assert.equal(
    GITHUB_PRIVACY_NOTE,
    '로그인 이름만 저장해요. 토큰·비공개 저장소는 저장하거나 읽지 않아요.',
  )
  assert.equal(GITHUB_MOCK_BAND, '모의 연결(실제 GitHub 아님)')
})

test('승인 결과 띠: connected 는 성공, denied 는 안내, error 는 이유별 문구', () => {
  assert.equal(resultBanner({ result: 'connected' }).tone, 'success')
  assert.equal(resultBanner({ result: 'denied' }).tone, 'info')
  const reasons = ['STATE_MISMATCH', 'EXCHANGE_FAILED', 'ACCOUNT_IN_USE', 'ALREADY_CONNECTED']
  const messages = reasons.map((reason) => resultBanner({ result: 'error', reason }))
  for (const banner of messages) assert.equal(banner.tone, 'error')
  assert.equal(
    new Set(messages.map((b) => b.message)).size,
    reasons.length,
    '이유마다 문구가 다르다',
  )
  assert.match(messages[2].message, /다른 회원/)
})

test('error 인데 이유가 없거나 모르는 값이면 일반 문구를 쓰고, 값을 문구에 그대로 쓰지 않는다', () => {
  assert.equal(resultBanner({ result: 'error' }).message, GITHUB_GENERIC_ERROR)
  const odd = resultBanner({ result: 'error', reason: '<script>alert(1)</script>' })
  assert.equal(odd.message, GITHUB_GENERIC_ERROR)
  assert.equal(resultBanner({ result: 'error', reason: '__proto__' }).message, GITHUB_GENERIC_ERROR)
  assert.equal(resultBanner({ result: 'error', reason: 'toString' }).message, GITHUB_GENERIC_ERROR)
})

test('모르는 result·없는 result·문자열이 아닌 result 는 띠를 만들지 않는다', () => {
  assert.equal(resultBanner({}), null)
  assert.equal(resultBanner(), null)
  assert.equal(resultBanner({ result: 'hacked' }), null)
  assert.equal(resultBanner({ result: 'constructor' }), null)
  assert.equal(resultBanner({ result: 7 }), null)
  assert.equal(resultBanner({ result: null }), null)
})

test('같은 쿼리가 여러 번 오면(배열) 첫 값을 쓴다', () => {
  assert.equal(resultBanner({ result: ['connected', 'denied'] }).tone, 'success')
  assert.equal(
    resultBanner({ result: 'error', reason: ['ACCOUNT_IN_USE', 'x'] }).message,
    resultBanner({ result: 'error', reason: 'ACCOUNT_IN_USE' }).message,
  )
})

test('주소에서 result·reason 만 지우고 다른 쿼리는 둔다', () => {
  assert.deepEqual(queryWithoutResult({ result: 'connected', reason: 'x', from: 'mypage' }), {
    from: 'mypage',
  })
  assert.deepEqual(queryWithoutResult({}), {})
  assert.deepEqual(queryWithoutResult(), {})
  assert.equal(hasResultQuery({ result: 'denied' }), true)
  assert.equal(hasResultQuery({ reason: 'x' }), true)
  assert.equal(hasResultQuery({ from: 'mypage' }), false)
  assert.equal(hasResultQuery({}), false)
})

test('연결 응답 정리: 연결 안 됨이면 로그인·시각이 비고, configured 는 true 일 때만 true', () => {
  assert.deepEqual(normalizeConnection({ configured: true, connected: false }), {
    configured: true,
    connected: false,
    login: '',
    connectedAt: '',
  })
  assert.deepEqual(
    normalizeConnection({
      configured: true,
      connected: true,
      login: 'octo',
      connectedAt: '2026-12-05T12:33:10',
    }),
    {
      configured: true,
      connected: true,
      login: 'octo',
      connectedAt: '2026-12-05T12:33:10',
    },
  )
  assert.equal(
    normalizeConnection({ connected: false }).configured,
    false,
    'configured 가 없으면 준비 안 됨',
  )
  assert.equal(normalizeConnection({ configured: 'true', connected: false }).configured, false)
  assert.equal(
    normalizeConnection({ configured: true, connected: 'yes', login: 'x' }).connected,
    false,
  )
  assert.equal(
    normalizeConnection({ configured: true, connected: false, login: 'leftover' }).login,
    '',
    '연결 안 됨이면 남은 이름을 보이지 않는다',
  )
  assert.equal(normalizeConnection().connected, false)
  assert.equal(normalizeConnection({ configured: true, connected: true, login: 42 }).login, '')
})

test('연결 시각 문구', () => {
  assert.equal(connectedAtText('2026-12-05T12:33:10'), '2026.12.05 12:33')
  assert.equal(connectedAtText(''), '')
  assert.equal(connectedAtText(null), '')
  assert.equal(connectedAtText('아무 값'), '')
})

test('프로필 주소는 GitHub 로그인 이름 규칙에 맞을 때만 만든다', () => {
  assert.equal(profileUrl('octo-cat'), 'https://github.com/octo-cat')
  assert.equal(profileUrl('a'), 'https://github.com/a')
  assert.equal(profileUrl('mock-user'), 'https://github.com/mock-user')
  assert.equal(profileUrl(''), '')
  assert.equal(profileUrl(null), '')
  assert.equal(profileUrl('../evil'), '')
  assert.equal(profileUrl('a/b'), '')
  assert.equal(profileUrl('-lead'), '')
  assert.equal(profileUrl('trail-'), '')
  assert.equal(profileUrl('x'.repeat(101)), '')
})

test('오류 문구: 키 없음·이미 연결됨·네트워크는 고정 문구, 그 밖은 서버 문구, 없으면 일반 문구', () => {
  assert.equal(
    githubConnectionErrorMessage({ code: 'GITHUB_NOT_CONFIGURED' }),
    GITHUB_NOT_CONFIGURED_MESSAGE,
  )
  assert.match(
    githubConnectionErrorMessage({ code: 'GITHUB_ALREADY_CONNECTED' }),
    /먼저 연결을 해제/,
  )
  assert.match(githubConnectionErrorMessage({ code: 'NETWORK_ERROR' }), /서버에 연결하지 못했어요/)
  assert.equal(githubConnectionErrorMessage({ code: 'X', message: '서버가 준 말' }), '서버가 준 말')
  assert.equal(githubConnectionErrorMessage({}), GITHUB_GENERIC_ERROR)
  assert.equal(githubConnectionErrorMessage(), GITHUB_GENERIC_ERROR)
})

test('이동 대상: 같은 사이트 경로는 화면 전환, https 주소는 브라우저 이동, 그 밖은 막는다', () => {
  assert.deepEqual(navigationTarget('/github?result=connected'), {
    type: 'route',
    to: '/github?result=connected',
  })
  assert.deepEqual(navigationTarget(' /github '), { type: 'route', to: '/github' })
  const external = navigationTarget('https://github.com/login/oauth/authorize?client_id=x&state=y')
  assert.equal(external.type, 'external')
  assert.match(external.to, /^https:\/\/github\.com\/login\/oauth\/authorize\?/)
  for (const bad of [
    'javascript:alert(1)',
    'http://github.com/login',
    '//evil.example/x',
    '/\\evil.example',
    'data:text/html,x',
    'ftp://x',
    'github.com',
    '',
    '   ',
    null,
    undefined,
    7,
    {},
  ]) {
    assert.equal(navigationTarget(bad), null, String(bad))
  }
})
