import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ANONYMOUS_NAME,
  DEFAULT_EXPIRY_DAYS,
  EXPIRY_DAYS,
  LOST_LINK_GUIDE,
  MAX_OPEN_SHARES,
  RENEW_CONFIRM,
  SHARE_ERROR_MESSAGES,
  appendSharePage,
  buildShareRequest,
  buildShareUrl,
  dateTimeText,
  defaultShareRoleId,
  emptySharePaging,
  expiryLabel,
  hasMoreShares,
  isStaleShared,
  isWellFormedToken,
  openShareCount,
  shareActions,
  shareBlockReason,
  shareErrorMessage,
  shareFlagLabels,
  shareLimitReached,
  shareRoleLabel,
  shareStatusOf,
  sharedErrorView,
  sharedScoreKind,
} from '../src/api/shareRules.js'

const TOKEN = 'a'.repeat(43)

test('만료 선택지는 1·7·30일이고 기본은 7일이다', () => {
  assert.deepEqual(EXPIRY_DAYS, [1, 7, 30])
  assert.equal(DEFAULT_EXPIRY_DAYS, 7)
  assert.equal(expiryLabel(30), '30일')
  assert.equal(MAX_OPEN_SHARES, 5)
})

test('토큰 형식은 URL-safe 43자만 맞고 줄바꿈·패딩·표준 Base64 글자는 틀리다', () => {
  assert.ok(isWellFormedToken(TOKEN))
  assert.ok(isWellFormedToken('A-_'.repeat(14) + 'a'))
  for (const bad of [
    '',
    'abc',
    'a'.repeat(42),
    'a'.repeat(44),
    `${'a'.repeat(42)}=`,
    `${'a'.repeat(42)}+`,
    `${'a'.repeat(42)}/`,
    `${TOKEN}\n`,
    '가'.repeat(43),
    null,
    undefined,
    12,
  ]) {
    assert.ok(!isWellFormedToken(bad), `${String(bad)} 가 통과했다`)
  }
})

test('안내 문구는 설계에서 정한 그대로다', () => {
  assert.equal(
    LOST_LINK_GUIDE,
    "링크는 만들 때 한 번만 보여요. 잃어버리면 회수하고 '링크 다시 만들기'로 새로 만들어 주세요.",
  )
  assert.equal(RENEW_CONFIRM, '이전 링크는 바로 닫혀요. 새 링크를 만들까요?')
  assert.equal(ANONYMOUS_NAME, '익명의 탐색자')
})

test('상태 배지: 열림·만료·회수. 모르는 값은 열림으로 본다', () => {
  assert.equal(shareStatusOf('OPEN').label, '열려 있음')
  assert.equal(shareStatusOf('EXPIRED').label, '만료됨')
  assert.equal(shareStatusOf('REVOKED').label, '회수됨')
  assert.equal(shareStatusOf('???').label, '열려 있음')
})

test('서버 오류 코드마다 같은 문구를 쓰고, 표에 없으면 서버 문구를 쓴다', () => {
  for (const code of [
    'INVALID_EXPIRY',
    'ANALYSIS_NOT_FOUND',
    'JOB_ROLE_NOT_FOUND',
    'ANALYSIS_INVALIDATED',
    'SHARE_LIMIT',
    'SHARE_NOT_FOUND',
    'SHARE_EXPIRED',
    'SHARE_UNAVAILABLE',
  ]) {
    assert.ok(SHARE_ERROR_MESSAGES[code], `${code} 문구가 없다`)
    assert.equal(shareErrorMessage({ code, message: '서버 문구' }), SHARE_ERROR_MESSAGES[code])
  }
  assert.match(SHARE_ERROR_MESSAGES.SHARE_LIMIT, /5개/)
  assert.equal(shareErrorMessage({ code: 'NOPE', message: '서버 문구' }), '서버 문구')
  assert.equal(shareErrorMessage(null), '요청을 처리하지 못했어요.')
})

test('멘토 화면 오류: 404 는 같은 안내, 410 은 만료와 근거 삭제를 가르고, 그 밖은 다시 시도', () => {
  const missing = sharedErrorView({ status: 404, code: 'SHARE_NOT_FOUND' })
  assert.equal(missing.kind, 'notfound')
  assert.equal(missing.message, '이 링크는 볼 수 없어요. 링크가 틀렸거나 주인이 닫았을 수 있어요.')
  assert.equal(missing.retry, false)
  const expired = sharedErrorView({ status: 410, code: 'SHARE_EXPIRED' })
  assert.equal(expired.kind, 'expired')
  assert.equal(expired.message, '링크가 만료됐어요. 보낸 사람에게 새 링크를 요청하세요.')
  assert.equal(sharedErrorView({ status: 410, code: 'SHARE_UNAVAILABLE' }).kind, 'unavailable')
  for (const err of [
    { status: 0, code: 'NETWORK_ERROR' },
    { status: 500, code: 'UNKNOWN' },
    null,
  ]) {
    const view = sharedErrorView(err)
    assert.equal(view.kind, 'error')
    assert.equal(view.retry, true)
  }
})

test('복사할 주소는 화면 origin 과 서버가 준 sharePath 를 잇는다', () => {
  assert.equal(
    buildShareUrl(`/shared/${TOKEN}`, 'https://jobslab.example'),
    `https://jobslab.example/shared/${TOKEN}`,
  )
  assert.equal(
    buildShareUrl('/shared/x', 'https://jobslab.example/'),
    'https://jobslab.example/shared/x',
  )
})

test('서버 시각은 분까지만 보인다', () => {
  assert.equal(dateTimeText('2026-12-11T14:00:00.123456'), '2026-12-11 14:00')
  assert.equal(dateTimeText(null), '')
})

test('열려 있는 공유만 세고 5개면 한도에 닿는다 (회수·만료는 세지 않는다)', () => {
  const open = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1, status: 'OPEN' }))
  const closed = [
    { id: 90, status: 'REVOKED' },
    { id: 91, status: 'EXPIRED' },
  ]
  assert.equal(openShareCount([...open(4), ...closed]), 4)
  assert.equal(shareLimitReached([...open(4), ...closed]), false)
  assert.equal(shareLimitReached(open(5)), true)
  assert.equal(shareLimitReached([]), false)
})

test('근거가 지워진 분석과 직무 없는 분석은 미리 막고, 오래된(STALE) 분석은 공유할 수 있다', () => {
  const scores = [{ jobRoleId: 1, jobRoleName: '백엔드', holdReason: null }]
  assert.equal(shareBlockReason({ status: 'CURRENT', scores }), '')
  assert.equal(shareBlockReason({ status: 'STALE', scores }), '')
  assert.equal(
    shareBlockReason({ status: 'INVALIDATED', scores }),
    SHARE_ERROR_MESSAGES.ANALYSIS_INVALIDATED,
  )
  assert.notEqual(shareBlockReason({ status: 'CURRENT', scores: [] }), '')
  assert.notEqual(shareBlockReason(null), '')
})

test('처음 고르는 직무: 보던 직무가 있으면 그것, 없으면 첫 직무', () => {
  const analysis = { scores: [{ jobRoleId: 3 }, { jobRoleId: 1 }] }
  assert.equal(defaultShareRoleId(analysis, 1), 1)
  assert.equal(defaultShareRoleId(analysis, 9), 3)
  assert.equal(defaultShareRoleId(analysis, null), 3)
  assert.equal(defaultShareRoleId({ scores: [] }, 1), null)
  assert.equal(shareRoleLabel({ jobRoleName: '백엔드', holdReason: null }), '백엔드')
  assert.equal(shareRoleLabel({ jobRoleName: 'QA', holdReason: 'NO_EVIDENCE' }), 'QA (판단 보류)')
})

test('요청 본문은 숫자·불리언으로 맞추고 체크박스는 꺼 둔 것이 기본이다', () => {
  assert.deepEqual(buildShareRequest({ analysisId: '44', jobRoleId: '1' }), {
    analysisId: 44,
    jobRoleId: 1,
    includeExperiences: false,
    showNickname: false,
    expiresInDays: 7,
  })
  const full = buildShareRequest({
    analysisId: 44,
    jobRoleId: 2,
    includeExperiences: true,
    showNickname: true,
    expiresInDays: '30',
  })
  assert.equal(full.includeExperiences, true)
  assert.equal(full.showNickname, true)
  assert.equal(full.expiresInDays, 30)
  // 참 같은 값("yes", 1)이어도 정확히 true 일 때만 켠다
  assert.equal(
    buildShareRequest({ analysisId: 1, jobRoleId: 1, includeExperiences: 'yes' })
      .includeExperiences,
    false,
  )
})

test('목록 한 줄: 무엇을 공개했는지와 가능한 동작', () => {
  assert.deepEqual(shareFlagLabels({ includeExperiences: false, showNickname: false }), ['익명'])
  assert.deepEqual(shareFlagLabels({ includeExperiences: true, showNickname: true }), [
    '근거 경험 공개',
    '닉네임 공개',
  ])
  assert.deepEqual(shareActions({ status: 'OPEN' }), { canRevoke: true, canRenew: true })
  assert.deepEqual(shareActions({ status: 'EXPIRED' }), { canRevoke: false, canRenew: true })
  assert.deepEqual(shareActions({ status: 'REVOKED' }), { canRevoke: false, canRenew: true })
})

test('멘토 화면: 보류와 점수, 오래됨 띠를 가른다', () => {
  assert.equal(sharedScoreKind({ holdReason: 'EXPERIENCE_COUNT_LT_2' }), 'hold')
  assert.equal(sharedScoreKind({ holdReason: null, experienceScore: 35.7 }), 'scored')
  assert.ok(isStaleShared({ status: 'STALE' }))
  assert.ok(!isStaleShared({ status: 'CURRENT' }))
})

test('목록 쪽 합치기: 겹친 id 는 한 번만 남고 다음 쪽 번호는 항상 하나씩 는다', () => {
  let paging = emptySharePaging()
  paging = appendSharePage(paging, { content: [{ id: 3 }, { id: 2 }], totalElements: 3 })
  assert.deepEqual(
    paging.items.map((i) => i.id),
    [3, 2],
  )
  assert.equal(paging.nextPage, 1)
  assert.ok(hasMoreShares(paging, 2))
  // 그 사이 목록이 밀려 2 가 다시 온다
  paging = appendSharePage(paging, { content: [{ id: 2 }, { id: 1 }], totalElements: 3 })
  assert.deepEqual(
    paging.items.map((i) => i.id),
    [3, 2, 1],
  )
  assert.equal(paging.nextPage, 2)
  assert.ok(!hasMoreShares(paging, 2))
})
