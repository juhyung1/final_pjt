import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ANONYMOUS_NAME,
  DEFAULT_EXPIRY_DAYS,
  EXPIRY_DAYS,
  LOST_LINK_GUIDE,
  MASKED_PLACEHOLDER,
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
  maskedLinkText,
  normalizeOpenCount,
  normalizeShareItem,
  normalizeShareList,
  shareActions,
  shareBlockReason,
  shareErrorMessage,
  shareFlagLabels,
  shareLimitReached,
  shareRoleLabel,
  shareRoleNotice,
  shareScopeHint,
  SERVICE_INTRO,
  STALE_NOTICE,
  shareStatusOf,
  sharedErrorView,
  sharedScoreKind,
} from '../src/api/shareRules.ts'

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
    "링크는 화면에 가려 두고 '복사'로 언제든 가져갈 수 있어요. 기간은 '연장'으로 늘리고, 더 쓰지 않으면 '회수'해 주세요.",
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

test('열린 개수는 서버가 준 숫자로 판단하고 5개면 한도에 닿는다', () => {
  assert.equal(normalizeOpenCount(4), 4)
  assert.equal(normalizeOpenCount(0), 0)
  for (const bad of [undefined, null, '4', -1, 4.5, NaN, [], {}]) {
    assert.equal(normalizeOpenCount(bad), null, `${String(bad)} 는 모름(null)이다`)
  }
  assert.equal(shareLimitReached(0), false)
  assert.equal(shareLimitReached(4), false)
  assert.equal(shareLimitReached(5), true)
  assert.equal(shareLimitReached(6), true)
})

test('열린 개수를 모르면(못 받았거나 모양이 틀림) 모달이 막지 않고 서버가 판단한다', () => {
  assert.equal(shareLimitReached(null), false)
  assert.equal(shareLimitReached(undefined), false)
  // 항목 배열을 세던 옛 방식은 더 이상 한도를 판단하지 않는다(쪽 내용은 전체가 아니다)
  const fiveOpenItems = Array.from({ length: 5 }, (_, i) => ({ id: i + 1, status: 'OPEN' }))
  assert.equal(shareLimitReached(fiveOpenItems), false)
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
  assert.equal(shareRoleLabel({ jobRoleName: 'QA', holdReason: 'NO_EVIDENCE' }), 'QA (근거 부족)')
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
  assert.deepEqual(shareFlagLabels({ includeExperiences: false, showNickname: false }), [
    '점수만',
    '익명',
  ])
  assert.deepEqual(shareFlagLabels({ includeExperiences: true, showNickname: true }), [
    '점수 + 근거 경험',
    '닉네임 공개',
  ])
  assert.deepEqual(shareActions({ status: 'OPEN', copyable: true }), {
    canRevoke: true,
    canRenew: true,
    canCopy: true,
    canExtend: true,
    needsReissue: false,
  })
  // 열려 있지만 복사할 수 없는 예전 링크: 복사 대신 "복사하려면 재발급"
  assert.deepEqual(shareActions({ status: 'OPEN', copyable: false }), {
    canRevoke: true,
    canRenew: true,
    canCopy: false,
    canExtend: true,
    needsReissue: true,
  })
  // 만료된 링크는 연장(같은 주소로 다시 열기)만 된다. 회수된 링크는 연장도 안 된다.
  assert.deepEqual(shareActions({ status: 'EXPIRED', copyable: false }), {
    canRevoke: false,
    canRenew: true,
    canCopy: false,
    canExtend: true,
    needsReissue: false,
  })
  assert.deepEqual(shareActions({ status: 'REVOKED', copyable: false }), {
    canRevoke: false,
    canRenew: true,
    canCopy: false,
    canExtend: false,
    needsReissue: false,
  })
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

test('목록 쪽 합치기: openCount 는 가장 나중에 받은 서버 값이고, 응답에 없거나 틀리면 이전 값을 둔다', () => {
  assert.equal(emptySharePaging().openCount, null)
  let paging = appendSharePage(emptySharePaging(), {
    content: [{ id: 3 }],
    totalElements: 60,
    openCount: 5,
  })
  assert.equal(paging.openCount, 5)
  // 둘째 쪽에는 열린 링크가 없어도 전체 기준 값이 그대로 온다
  paging = appendSharePage(paging, { content: [{ id: 2 }], totalElements: 60, openCount: 5 })
  assert.equal(paging.openCount, 5)
  paging = appendSharePage(paging, { content: [{ id: 1 }], totalElements: 60, openCount: 4 })
  assert.equal(paging.openCount, 4)
  paging = appendSharePage(paging, { content: [], totalElements: 60 })
  assert.equal(paging.openCount, 4)
  paging = appendSharePage(paging, { content: [], totalElements: 60, openCount: '9' })
  assert.equal(paging.openCount, 4)
})

test('목록 응답: 서버의 openCount 를 그대로 쓰고 항목은 기본값으로 맞춘다 (모르면 null)', () => {
  const served = {
    content: [
      { id: 3, jobRole: { id: 1, name: '백엔드' }, status: 'EXPIRED', includeExperiences: true },
    ],
    page: 1,
    size: 50,
    totalElements: 60,
    openCount: 5,
  }
  const list = normalizeShareList(served)
  assert.equal(list.openCount, 5, '이 쪽에는 열린 항목이 없어도 서버가 준 전체 값을 쓴다')
  assert.equal(list.totalElements, 60)
  assert.deepEqual(list.content[0], {
    id: 3,
    jobRole: { id: 1, name: '백엔드' },
    status: 'EXPIRED',
    expiresAt: null,
    createdAt: null,
    lastViewedAt: null,
    viewCount: 0,
    includeExperiences: true,
    showNickname: false,
    copyable: false,
    maskedLink: null,
  })
  assert.equal(normalizeShareList({ content: [] }).openCount, null)
  assert.equal(normalizeShareList({ content: [], openCount: 'x' }).openCount, null)
  assert.equal(normalizeShareList({}).content.length, 0)
  assert.equal(normalizeShareItem({ id: 1 }).status, 'OPEN')
})

test('처음 고르는 직무: 근거가 있는 직무를 우선하고 근거 부족 직무는 피한다', () => {
  const analysis = {
    scores: [
      { jobRoleId: 1, jobRoleName: '백엔드', holdReason: 'NO_EVIDENCE', evidenceCount: 0 },
      { jobRoleId: 2, jobRoleName: 'QA', holdReason: null, evidenceCount: 3 },
      { jobRoleId: 3, jobRoleName: '프론트엔드', holdReason: null, evidenceCount: 5 },
      { jobRoleId: 4, jobRoleName: '데이터', holdReason: null, evidenceCount: 5 },
    ],
  }
  // 보던 직무가 근거 부족이면 보던 직무를 따르지 않는다. 근거가 가장 많은 직무(같으면 앞쪽)를 고른다
  assert.equal(defaultShareRoleId(analysis, 1), 3)
  assert.equal(defaultShareRoleId(analysis, null), 3)
  // 보던 직무에 근거가 있으면 그것을 따른다
  assert.equal(defaultShareRoleId(analysis, 2), 2)
  // 근거 있는 직무가 하나도 없으면 보던 직무, 없으면 첫 직무
  const allHold = {
    scores: [
      { jobRoleId: 7, holdReason: 'NO_EVIDENCE' },
      { jobRoleId: 8, holdReason: 'NO_EVIDENCE' },
    ],
  }
  assert.equal(defaultShareRoleId(allHold, 8), 8)
  assert.equal(defaultShareRoleId(allHold, null), 7)
})

test('근거 부족 직무를 고르면 멘토에게 무엇이 보이는지 알리고, 근거 경험 선택은 한 줄로 설명한다', () => {
  assert.match(shareRoleNotice({ holdReason: 'NO_EVIDENCE' }), /근거 부족/)
  assert.equal(shareRoleNotice({ holdReason: null }), '')
  assert.equal(shareRoleNotice(undefined), '')
  assert.match(shareScopeHint(false), /점수만 보이고 경험은 보이지 않아요/)
  assert.match(shareScopeHint(true), /근거가 된 경험/)
  assert.match(SERVICE_INTRO, /Fitroute/)
})

test('오래됨 안내는 링크가 아니라 분석을 만든 시점을 기준으로 쓴다', () => {
  assert.match(STALE_NOTICE, /이 분석을 만든 뒤/)
  assert.match(STALE_NOTICE, /분석을 만들 때의 기록 기준/)
  assert.doesNotMatch(STALE_NOTICE, /링크를 만/)
})

test('가린 링크는 서버가 준 끝 4글자만 보이고 복사할 수 없으면 자리 표시만 보인다', () => {
  const item = normalizeShareItem({ id: 1, copyable: true, maskedLink: '/shared/••••••••abcd' })
  assert.equal(item.copyable, true)
  assert.equal(maskedLinkText(item), '/shared/••••••••abcd')
  const legacy = normalizeShareItem({ id: 2 })
  assert.equal(legacy.copyable, false)
  assert.equal(legacy.maskedLink, null)
  assert.equal(maskedLinkText(legacy), MASKED_PLACEHOLDER)
  assert.ok(!MASKED_PLACEHOLDER.match(/[A-Za-z0-9_-]{4}$/), '자리 표시에 토큰 글자가 없다')
})

test('연장·복사 오류 코드는 모두 화면 문구가 있다', () => {
  for (const code of ['SHARE_NOT_OPEN', 'SHARE_NOT_COPYABLE', 'SHARE_REVOKED', 'EXTEND_LIMIT']) {
    assert.ok(SHARE_ERROR_MESSAGES[code], code)
  }
})
