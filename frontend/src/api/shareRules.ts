// JL15 멘토 읽기 전용 공유의 화면 규칙 (순수 함수만 둔다. 네트워크·화면 코드는 shares.ts 와 각 화면에 있다).
// 서버 규칙(백엔드 ShareDtos·ShareService·SharedViewService)과 같은 값을 쓰고, node 테스트(tests/share-rules.test.mjs)가 직접 불러 확인한다.

import type {
  RawShareItem,
  RawShareList,
  ShareActions,
  ShareError,
  ShareItem,
  ShareList,
  ShareOptions,
  SharePaging,
  ShareRequestBody,
  ShareRoleScore,
  ShareStatusInfo,
  ShareableAnalysis,
  SharedAnalysis,
  SharedErrorView,
} from '@/types/share'

/** 만료 선택지(일). 서버는 1·7·30 만 받고 비우면 7이다. 연장(extend)도 같은 값이고 지금부터 최대 90일까지다. */
export const EXPIRY_DAYS: number[] = [1, 7, 30]
export const DEFAULT_EXPIRY_DAYS = 7
/** 한 사람이 동시에 열어 둘 수 있는 공유 수. 회수·만료된 것은 세지 않는다. */
export const MAX_OPEN_SHARES = 5
/** 한 번에 받는 수. 서버 최대(50)로 받아 열려 있는 링크(최대 5개)가 첫 쪽에 모두 들어오게 한다. */
export const SHARE_PAGE_SIZE = 50
/** 닉네임을 숨길 때 멘토 화면에 보이는 이름 (서버 ShareDtos.ANONYMOUS_NAME 과 같다) */
export const ANONYMOUS_NAME = '익명의 탐색자'

/** 토큰은 32바이트 무작위를 URL-safe Base64(패딩 없음)로 쓴 43자다. 이 모양이 아니면 서버는 DB 를 보지 않고 404 다. */
export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/
export const isWellFormedToken = (token: unknown): boolean =>
  typeof token === 'string' && TOKEN_PATTERN.test(token)

/** 공유 관리(S-31) 맨 위 한 줄 설명 */
export const SHARE_MANAGE_INTRO = '멘토·지인에게 보낸 내 분석 링크를 관리해요.'
/** 공유 관리(S-31) 안내. 링크는 화면에 가려 두고 복사 버튼으로만 가져간다. */
export const LOST_LINK_GUIDE =
  "링크는 화면에 가려 두고 '복사'로 언제든 가져갈 수 있어요. 기간은 '연장'으로 늘리고, 더 쓰지 않으면 '회수'해 주세요."
/** 복사할 수 없는 예전 링크에 붙이는 안내 */
export const REISSUE_HINT = '복사하려면 재발급'
/** 가려서 보이는 링크의 자리 표시 (복사할 수 없는 링크) */
export const MASKED_PLACEHOLDER = '/shared/••••••••••••'
/** 연장 선택지 옆 안내 */
export const EXTEND_HINT = '연장은 지금 기간 뒤에 더해요. 최대 90일까지 늘릴 수 있어요.'

/** 공유 만들기 모달에서 멘토에게 무엇이 보이는지 */
export const VISIBLE_TO_MENTOR =
  '멘토에게는 직무 이름, 분석 기간, 두 점수, 4분면(또는 근거 부족 이유), 근거 개수만 보여요. AI 브리핑, 체크아웃 메모, 결과물 링크, 실명, 아이디는 보이지 않아요.'
/** 공유 화면 맨 아래 서비스 소개. 링크를 받은 사람이 서비스가 무엇인지 알 수 있게 한다. */
export const SERVICE_INTRO = 'Fitroute는 내 경험 기록으로 IT 직무를 직접 해 보며 고르는 서비스예요.'
export const STALE_NOTICE =
  '이 분석을 만든 뒤 주인이 근거로 쓴 기록을 고치거나 더했어요. 아래 값은 분석을 만들 때의 기록 기준이라 지금 기록과 다를 수 있어요.'
export const RANKING_NOTE = '직무를 고르기 위한 참고 값이에요. 직무 사이의 순위는 아니에요.'
export const RENEW_CONFIRM = '이전 링크는 바로 닫혀요. 새 링크를 만들까요?'

export const EXPIRY_LABELS: Record<number, string> = { 1: '1일', 7: '7일', 30: '30일' }
export const expiryLabel = (days: number): string => EXPIRY_LABELS[days] ?? `${days}일`

/** 공유 한 건의 상태 (서버 status: OPEN · EXPIRED · REVOKED). tone 은 배지 색을 고른다. */
export const SHARE_STATUSES: Record<string, ShareStatusInfo> = {
  OPEN: { label: '열려 있음', tone: 'success' },
  EXPIRED: { label: '만료됨', tone: 'neutral' },
  REVOKED: { label: '회수됨', tone: 'neutral' },
}
export const shareStatusOf = (value: string): ShareStatusInfo =>
  SHARE_STATUSES[value] ?? SHARE_STATUSES.OPEN

// 서버 오류 코드 → 화면 문구. 서버 message 가 있어도 이 표를 먼저 쓴다(같은 코드는 어느 화면에서나 같은 문구).
export const SHARE_ERROR_MESSAGES: Record<string, string> = {
  VALIDATION_FAILED: '입력한 내용을 확인해 주세요.',
  INVALID_EXPIRY: '만료는 1일, 7일, 30일 중에서 골라 주세요.',
  INVALID_PAGE: '목록 쪽 번호가 맞지 않아요. 다시 불러와 주세요.',
  ANALYSIS_NOT_FOUND: '분석을 찾을 수 없어요. 지워졌거나 내 분석이 아니에요.',
  JOB_ROLE_NOT_FOUND: '이 분석에 없는 직무예요.',
  ANALYSIS_INVALIDATED: '근거로 쓴 기록이 지워져서 이 분석은 공유할 수 없어요. 다시 분석해 주세요.',
  SHARE_LIMIT: `열려 있는 공유는 ${MAX_OPEN_SHARES}개까지예요. 쓰지 않는 링크를 회수한 뒤 다시 만들어 주세요.`,
  SHARE_NOT_FOUND: '공유 링크를 찾을 수 없어요. 이미 지워졌거나 내 링크가 아니에요.',
  SHARE_NOT_OPEN: '회수하거나 만료된 링크는 복사할 수 없어요. 연장하거나 다시 만들어 주세요.',
  SHARE_NOT_COPYABLE: "이 링크는 복사할 수 없어요. '링크 다시 만들기'로 새 링크를 만들어 주세요.",
  SHARE_REVOKED: "회수한 링크는 연장할 수 없어요. '링크 다시 만들기'로 새 링크를 만들어 주세요.",
  EXTEND_LIMIT: "이미 최대(90일)까지 늘렸어요. 더 늘리려면 '링크 다시 만들기'를 써 주세요.",
  SHARE_EXPIRED: '링크가 만료됐어요. 보낸 사람에게 새 링크를 요청하세요.',
  SHARE_UNAVAILABLE: '공유한 분석의 근거가 지워져서 더는 볼 수 없어요.',
}

/** toApiError 결과를 화면 문구로. 표에 없는 코드는 서버 message 를 그대로 쓴다. */
export function shareErrorMessage(apiError: ShareError | null | undefined): string {
  const code = apiError?.code
  return (
    (code ? SHARE_ERROR_MESSAGES[code] : undefined) ??
    apiError?.message ??
    '요청을 처리하지 못했어요.'
  )
}

/**
 * 멘토 화면(S-32)이 오류 응답을 어떻게 보일지.
 * 404(없거나 회수됨, 형식이 틀린 링크도 같다)와 410(만료·근거 삭제)은 다시 시도해도 같으니 안내만 하고,
 * 그 밖(네트워크·서버 오류)은 다시 시도를 보인다.
 */
export function sharedErrorView(apiError: ShareError | null | undefined): SharedErrorView {
  const status = apiError?.status ?? 0
  const code = apiError?.code
  if (status === 404) {
    return {
      kind: 'notfound',
      message: '이 링크는 볼 수 없어요. 링크가 틀렸거나 주인이 닫았을 수 있어요.',
      retry: false,
    }
  }
  if (status === 410 && code === 'SHARE_UNAVAILABLE') {
    return { kind: 'unavailable', message: SHARE_ERROR_MESSAGES.SHARE_UNAVAILABLE, retry: false }
  }
  if (status === 410) {
    return { kind: 'expired', message: SHARE_ERROR_MESSAGES.SHARE_EXPIRED, retry: false }
  }
  return { kind: 'error', message: '불러오지 못했어요. 잠시 후 다시 시도해 주세요.', retry: true }
}

/** 서버가 준 sharePath(/shared/토큰)를 복사해 보낼 전체 주소로. origin 은 화면의 location.origin 이다. */
export function buildShareUrl(sharePath: string, origin: string | null | undefined): string {
  return `${String(origin ?? '').replace(/\/+$/, '')}${sharePath}`
}

/** 서버 시각(시간대 없는 LocalDateTime, 서울 기준)을 "2026-12-11 14:00" 으로. 값이 없으면 빈 문자열. */
export function dateTimeText(value: string | null | undefined): string {
  if (!value) return ''
  return String(value).slice(0, 16).replace('T', ' ')
}

/**
 * 서버가 목록 응답에 실어 주는 openCount(열려 있는, 회수·만료 아닌 공유의 전체 수)를 숫자로 다듬는다. 모양이 틀리면 null(모름).
 * 목록은 만든 순 쪽이라 기록이 50건을 넘으면 열려 있는 링크가 첫 쪽 밖에 있을 수 있다. 그래서 화면은 받은 쪽의 항목을 세지 않고
 * 이 값을 쓴다(서버의 5개 한도 검사와 같은 조건이다).
 */
export function normalizeOpenCount(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null
}

/** 목록 한 줄을 화면이 쓰는 모양으로 맞춘다(빠진 값은 기본값). 토큰·분석 id 는 서버가 주지 않는다. */
export function normalizeShareItem(item: RawShareItem): ShareItem {
  return {
    id: item.id,
    jobRole: { id: item.jobRole?.id ?? null, name: item.jobRole?.name ?? '' },
    status: item.status ?? 'OPEN',
    expiresAt: item.expiresAt ?? null,
    createdAt: item.createdAt ?? null,
    lastViewedAt: item.lastViewedAt ?? null,
    viewCount: item.viewCount ?? 0,
    includeExperiences: item.includeExperiences === true,
    showNickname: item.showNickname === true,
    copyable: item.copyable === true,
    maskedLink: item.maskedLink ?? null,
  }
}

/** GET /shares 응답({ content, page, size, totalElements, openCount })을 화면 모양으로. openCount 는 모르면 null. */
export function normalizeShareList(data: RawShareList): ShareList {
  return {
    ...data,
    content: (data.content ?? []).map(normalizeShareItem),
    openCount: normalizeOpenCount(data.openCount),
  }
}

/** 열린 공유가 한도(5)에 닿았는지. 개수를 모르면(null) 막지 않고 서버(409 SHARE_LIMIT)가 판단한다. */
export const shareLimitReached = (openCount: number | null | undefined): boolean => {
  const count = normalizeOpenCount(openCount)
  return count !== null && count >= MAX_OPEN_SHARES
}

/**
 * 이 분석을 공유할 수 없는 이유 (없으면 빈 문자열). 서버가 409 로 막는 경우를 미리 걸러 낸다.
 * STALE(작성 뒤 기록이 바뀜)은 공유할 수 있다. 멘토 화면이 "작성 뒤 기록이 바뀌었어요"를 보인다.
 */
export function shareBlockReason(analysis: ShareableAnalysis | null | undefined): string {
  if (!analysis || !(analysis.scores ?? []).length)
    return '공유할 직무가 없어요. 분석을 먼저 해 주세요.'
  if (analysis.status === 'INVALIDATED') return SHARE_ERROR_MESSAGES.ANALYSIS_INVALIDATED
  return ''
}

/**
 * 공유할 직무의 처음 선택값. 근거가 없는 직무("근거 부족")는 공유해 봐야 점수가 없는 빈 화면이라 되도록 피한다.
 * 1) 보던 직무가 이 분석에 있고 근거가 있으면 그것, 2) 근거가 있는 직무 중 근거(evidenceCount)가 가장 많은 것(같으면 앞쪽),
 * 3) 근거 있는 직무가 하나도 없으면 보던 직무, 그것도 없으면 첫 직무. 직무가 없으면 null.
 */
export function defaultShareRoleId(
  analysis: ShareableAnalysis | null | undefined,
  preferredId: number | null = null,
): number | null {
  const scores = analysis?.scores ?? []
  const preferred =
    preferredId === null ? undefined : scores.find((s) => s.jobRoleId === preferredId)
  if (preferred && !preferred.holdReason) return preferred.jobRoleId
  let best: (typeof scores)[number] | undefined
  for (const score of scores) {
    if (score.holdReason) continue
    if (!best || (score.evidenceCount ?? 0) > (best.evidenceCount ?? 0)) best = score
  }
  if (best) return best.jobRoleId
  return preferred?.jobRoleId ?? scores[0]?.jobRoleId ?? null
}

/** 고른 직무가 근거 부족이면 알려 줄 문구(없으면 빈 문자열). 만들 수는 있지만 멘토 화면에는 점수 없이 이유만 보인다. */
export function shareRoleNotice(
  score: Pick<ShareRoleScore, 'holdReason'> | null | undefined,
): string {
  return score?.holdReason
    ? '이 직무는 근거가 부족해 멘토에게 점수 없이 "근거 부족"이라는 이유만 보여요. 점수를 보여 주려면 근거가 있는 직무를 골라 주세요.'
    : ''
}

/** "근거가 된 경험도 보여 주기" 아래 설명. 지금 선택에 따라 멘토 화면에 무엇이 보이는지 한 줄로 적는다. */
export function shareScopeHint(includeExperiences: boolean): string {
  return includeExperiences
    ? '켜져 있어요. 멘토 화면에 점수와 함께 근거가 된 경험의 날짜·종류·한 일·역량 태그가 보여요.'
    : '꺼져 있어요. 멘토 화면에는 점수만 보이고 경험은 보이지 않아요.'
}

/** 직무 선택지 문구. 보류인 직무는 점수가 없다고 알려 준다. */
export function shareRoleLabel(score: ShareRoleScore): string {
  return score.holdReason ? `${score.jobRoleName} (근거 부족)` : score.jobRoleName
}

/** POST /shares 본문. 체크박스는 꺼 둔 것이 기본이고(근거 경험·닉네임은 켠 사람만 공개), 만료는 7일이 기본이다. */
export function buildShareRequest({
  analysisId,
  jobRoleId,
  includeExperiences = false,
  showNickname = false,
  expiresInDays = DEFAULT_EXPIRY_DAYS,
}: ShareOptions): ShareRequestBody {
  return {
    analysisId: Number(analysisId),
    jobRoleId: Number(jobRoleId),
    includeExperiences: includeExperiences === true,
    showNickname: showNickname === true,
    expiresInDays: Number(expiresInDays),
  }
}

/** 공유 목록 한 줄의 "무엇을 공개했나" 문구들: 범위(점수만 / 점수 + 근거 경험)와 닉네임. */
export function shareFlagLabels(
  item: Pick<ShareItem, 'includeExperiences' | 'showNickname'>,
): string[] {
  const labels: string[] = []
  labels.push(item.includeExperiences ? '점수 + 근거 경험' : '점수만')
  labels.push(item.showNickname ? '닉네임 공개' : '익명')
  return labels
}

/**
 * 한 줄에서 할 수 있는 일: 회수는 열려 있는 링크만, 다시 만들기는 모든 링크(회수·만료된 것도 같은 설정으로 새 링크를 만든다).
 * 복사는 열려 있고 서버가 복사할 수 있다고 한 링크만, 연장은 회수되지 않은 링크(만료된 것도 같은 주소로 다시 열린다).
 * 열려 있는데 복사할 수 없는 링크(예전 링크)는 "복사하려면 재발급"을 보인다.
 */
export function shareActions(item: Pick<ShareItem, 'status' | 'copyable'>): ShareActions {
  const isOpen = item.status === 'OPEN'
  return {
    canRevoke: isOpen,
    canRenew: true,
    canCopy: isOpen && item.copyable === true,
    canExtend: item.status !== 'REVOKED',
    needsReissue: isOpen && item.copyable !== true,
  }
}

/** 카드에 보이는 가린 링크 글자. 서버가 준 maskedLink 가 없으면(복사 불가) 자리 표시만 보인다. */
export function maskedLinkText(item: Pick<ShareItem, 'maskedLink'>): string {
  return item.maskedLink ?? MASKED_PLACEHOLDER
}

/** 멘토 화면 점수 영역: 점수가 있으면 두 값, 보류면 이유 코드. */
export function sharedScoreKind(
  result: Pick<SharedAnalysis, 'holdReason'> | null | undefined,
): 'hold' | 'scored' {
  return result?.holdReason ? 'hold' : 'scored'
}

/** 작성 뒤 기록이 바뀐 분석인지 (멘토 화면 상단 띠) */
export const isStaleShared = (result: Pick<SharedAnalysis, 'status'> | null | undefined): boolean =>
  result?.status === 'STALE'

/**
 * 목록 쪽 합치기: 받은 쪽을 뒤에 붙이되 같은 id 는 한 번만 둔다. 다음에 요청할 쪽 번호를 함께 들고 있다.
 * openCount 는 가장 나중에 받은 응답의 값이다(서버가 쪽과 상관없이 전체 기준으로 준다). 모르면 null.
 */
export function emptySharePaging(): SharePaging {
  return { items: [], nextPage: 0, total: 0, openCount: null }
}

export function appendSharePage(paging: SharePaging, data: ShareList): SharePaging {
  const seen = new Set(paging.items.map((item) => item.id))
  const fresh = (data.content ?? []).filter((item) => !seen.has(item.id))
  return {
    items: [...paging.items, ...fresh],
    nextPage: paging.nextPage + 1,
    total: data.totalElements ?? paging.total,
    openCount: normalizeOpenCount(data.openCount) ?? paging.openCount,
  }
}

export function hasMoreShares(paging: SharePaging, pageSize: number = SHARE_PAGE_SIZE): boolean {
  return paging.nextPage * pageSize < paging.total
}
