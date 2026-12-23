// JL11 팀 초대·작업 피드백의 화면 규칙 (순수 함수만 둔다. 네트워크·화면 코드는 teams.ts 와 각 화면에 있다).
// 서버 규칙(백엔드 TeamDtos·TeamService·FeedbackService)과 같은 값을 쓰고, node 테스트(tests/team-rules.test.mjs)가 직접 불러 확인한다.

import type {
  Feedback,
  FeedbackActions,
  Team,
  TeamError,
  TeamShare,
  TeamSharePageInput,
  TeamSharePaging,
} from '@/types/team'

export const TEAM_NAME_MAX = 30
export const FEEDBACK_MAX = 500
/** 팀을 나간 작성자 표시. 닉네임 옆에 붙인다(탈퇴한 사용자에는 붙이지 않는다). */
export const LEFT_MEMBER_LABEL = '(나간 팀원)'

/**
 * 피드백 작성자가 그 팀을 나갔는지 (서버 author.left). 옛 서버는 값을 보내지 않으므로 없으면 false 다.
 * 탈퇴한 사용자는 "탈퇴한 사용자"로만 보이고 나간 팀원 표시는 붙이지 않는다.
 */
export function authorLeftOf(
  author: { withdrawn?: boolean; left?: boolean } | null | undefined,
): boolean {
  return author?.left === true && author.withdrawn !== true
}
export const INVITE_CODE_LENGTH = 8
export const TEAM_CAPACITY = 10
// 헷갈리는 0·O·1·I 를 뺀 32종 (서버 TeamDtos.CODE_ALPHABET 과 같다)
export const INVITE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const WITHDRAWN_NICKNAME = '탈퇴한 사용자'

/**
 * GET /teams/me 본문이 팀인지. 팀이 없으면 서버가 200 과 빈 본문('')을 주고, JSON null 이어도 팀 없음이다.
 * 팀이면 id 를 가진 객체다.
 */
export function isTeamBody(data: unknown): boolean {
  return typeof data === 'object' && data !== null && 'id' in data
}

/** 입력한 초대 코드를 서버에 보낼 모양으로: 앞뒤 공백을 지우고 대문자로 바꾼다. */
export function normalizeInviteCode(input: unknown): string {
  return String(input ?? '')
    .trim()
    .toUpperCase()
}

/** 초대 코드가 형식에 맞는지(8자, 허용 글자). 맞으면 빈 문자열, 아니면 안내 문구. */
export function validateInviteCode(input: unknown): string {
  const code = normalizeInviteCode(input)
  if (!code) return '초대 코드를 적어 주세요.'
  if (
    code.length !== INVITE_CODE_LENGTH ||
    [...code].some((ch) => !INVITE_CODE_ALPHABET.includes(ch))
  ) {
    return '초대 코드는 영문 대문자와 숫자 8자예요. (0·O·1·I 는 쓰지 않아요)'
  }
  return ''
}

/** 팀 이름 검사. 서버는 앞뒤 공백을 지운 뒤 1~30자를 본다. */
export function validateTeamName(input: unknown): string {
  const name = String(input ?? '').trim()
  if (!name) return '팀 이름을 적어 주세요.'
  if ([...name].length > TEAM_NAME_MAX) return `팀 이름은 ${TEAM_NAME_MAX}자까지 쓸 수 있어요.`
  return ''
}

/** 피드백 글 검사. 1~500자. */
export function validateFeedbackBody(input: unknown): string {
  const body = String(input ?? '')
  if (!body.trim()) return '피드백을 적어 주세요.'
  if ([...body].length > FEEDBACK_MAX) return `피드백은 ${FEEDBACK_MAX}자까지 쓸 수 있어요.`
  return ''
}

// 서버 오류 코드 → 화면 문구. 서버 message 가 있어도 이 표를 먼저 쓴다(같은 코드는 어느 화면에서나 같은 문구).
export const TEAM_ERROR_MESSAGES: Record<string, string> = {
  ALREADY_IN_TEAM: '이미 팀이 있어요. 한 사람은 한 팀에만 들 수 있어요.',
  TEAM_FULL: `정원이 찼어요. 한 팀은 ${TEAM_CAPACITY}명까지예요.`,
  INVITE_CODE_NOT_FOUND: '코드를 찾을 수 없어요. 팀원에게 다시 확인해 보세요.',
  NOT_IN_TEAM: '아직 팀이 없어요. 팀을 만들거나 초대 코드로 합류해 주세요.',
  ALREADY_SHARED: '이미 팀에 공유한 기록이에요.',
  EXPERIENCE_NOT_FOUND: '기록을 찾을 수 없어요. 지워졌거나 팀에 공유되지 않은 기록이에요.',
  FEEDBACK_NOT_FOUND: '피드백을 찾을 수 없어요. 이미 지워졌을 수 있어요.',
  OWN_EXPERIENCE: '내 기록에는 피드백을 쓸 수 없어요.',
  NOT_AUTHOR: '피드백은 쓴 사람만 고치거나 지울 수 있어요.',
  FEEDBACK_ADOPTED: '채택된 피드백은 고칠 수 없어요. 기록 주인이 채택을 취소하면 고칠 수 있어요.',
  NOT_OWNER: '기록 주인만 채택할 수 있어요.',
  ALREADY_INVITED: '이미 초대했어요. 답을 기다리고 있어요.',
  INVITEE_IN_TEAM: '이미 팀에 들어 있는 회원이에요.',
  INVITATION_NOT_FOUND: '초대를 찾을 수 없어요. 이미 답했을 수 있어요.',
  INVITATION_EXPIRED: '초대가 끝났어요. 초대한 사람이 팀을 나갔거나 팀이 없어졌어요.',
}

/** toApiError 결과를 화면 문구로. 표에 없는 코드는 서버 message 를 그대로 쓴다. */
export function teamErrorMessage(apiError: TeamError | null | undefined): string {
  const code = apiError?.code
  return (
    (code ? TEAM_ERROR_MESSAGES[code] : undefined) ??
    apiError?.message ??
    '요청을 처리하지 못했어요.'
  )
}

/** 채택한 피드백만 (S-08 "채택한 피드백"). 점수·근거 계산과는 무관한 표시용이다. */
export function adoptedFeedbacks(items: Feedback[] = []): Feedback[] {
  return items.filter((item) => item.adopted)
}

/** 공유된 작업 한 줄에서 피드백을 쓸 수 있는지. 내 작업에는 쓰지 못하고(서버 403) 채택은 S-08 에서 한다. */
export function canWriteFeedback(share: Pick<TeamShare, 'mine'> | null | undefined): boolean {
  return share?.mine === false
}

/**
 * 피드백 목록 한 건의 버튼 상태. 고치기·지우기는 쓴 사람만, 채택은 기록 주인만 한다.
 * 채택된 피드백은 고칠 수 없다(서버 409 FEEDBACK_ADOPTED, 주인이 채택한 글이 바뀌지 않게).
 */
export function feedbackActions(
  item: Pick<Feedback, 'mine'> & Partial<Pick<Feedback, 'adopted'>>,
  { isOwner }: { isOwner: boolean },
): FeedbackActions {
  const mine = item.mine === true
  return { canEdit: mine && item.adopted !== true, canDelete: mine, canAdopt: isOwner === true }
}

/** 팀원 수 문구. 예: "3명 / 최대 10명" */
/** 공개 프로필에 "팀 초대"를 보일지: 내가 팀에 있고, 상대가 우리 팀이 아니고, 자리가 있을 때. */
export function canInviteToTeam(team: Team | null, userId: number): boolean {
  return (
    team !== null &&
    team.memberCount < TEAM_CAPACITY &&
    !team.members.some((member) => member.id === userId)
  )
}

export function memberCountLabel(count: number): string {
  return `${count}명 / 최대 ${TEAM_CAPACITY}명`
}

/** 팀 나가기 확인 문구. 마지막 팀원이면 팀과 함께 채택한 피드백도 지워진다는 것을 알린다. 팀원이 여러 명으로 보여도 마지막이 될 수 있다는 조건부 경고를 함께 둔다. */
export function leaveTeamMessage(memberCount: number): string {
  if (memberCount <= 1) {
    return '내가 마지막 팀원이라 나가면 팀이 지워져요. 팀에 남은 피드백과 공유 기록이 사라지고, 채택한 피드백도 함께 지워져요. 지워진 피드백은 되돌릴 수 없어요.'
  }
  // 화면의 팀원 수는 오래됐을 수 있다(다른 팀원이 그 사이 나갔을 수 있다). 나가는 순간 내가 마지막이면 서버가 팀과 피드백을 지우므로 그 경우를 함께 알린다.
  return '나가면 내가 공유한 기록은 모두 공유가 꺼져요. 내가 쓴 피드백은 팀에 남아요. 다만 그 사이 다른 팀원이 모두 나가 내가 마지막이 되면 팀과 피드백(채택한 것 포함)이 함께 지워져요.'
}

/** 팀 나가기를 마친 뒤 토스트로 띄우는 문구. */
export const TEAM_LEFT_TOAST = {
  title: '팀에서 나갔어요',
  description: '새 팀을 만들거나 초대 코드로 합류할 수 있어요.',
} as const

/** 경험 상세 "팀 공유" 안내 문구. 팀원이 나 혼자면 팀원을 향해 말하지 않는다. */
export function teamShareHint(teamName: string, memberCount: number, shared: boolean): string {
  if (!shared) return '공유를 켜면 팀원이 피드백을 남길 수 있어요.'
  if (memberCount <= 1) {
    return '지금은 나 혼자예요. 초대 코드를 나눠 팀원을 모으면, 팀원이 이 기록의 한 일·날짜·종류·역량 태그를 보고 피드백을 남길 수 있어요. 체크아웃과 결과물 링크는 보이지 않아요.'
  }
  return `${teamName} 팀원이 이 기록의 한 일·날짜·종류·역량 태그를 보고 피드백을 남길 수 있어요. 체크아웃과 결과물 링크는 보이지 않아요.`
}

/** 공유 목록 한 쪽의 크기. 서버 상한(50) 안이다. */
export const SHARE_PAGE_SIZE = 20

/** 공유 목록 쪽 넘김 상태: items 는 지금까지 받은 것, nextPage 는 다음에 요청할 쪽 번호, ended 는 서버 끝에 닿았는지. */
export function emptySharePaging(): TeamSharePaging {
  return { items: [], nextPage: 0, total: 0, ended: false }
}

/**
 * 받은 한 쪽(data = 서버 페이지 응답)을 이어 붙인다. 다음 쪽 번호는 받은 개수가 아니라 요청한 쪽 번호에서 하나 올린다.
 * 목록이 중간에 바뀌어(공유가 더해지거나 빠져) 쪽이 겹쳐도 다음 요청은 항상 다음 쪽을 부르고, 겹친 것은 experienceId 로 한 번만 남긴다.
 * 받은 개수가 한 쪽보다 적으면 서버 끝이다(빈 쪽 포함).
 */
export function appendSharePage(
  paging: TeamSharePaging,
  data: TeamSharePageInput | null | undefined,
  size: number = SHARE_PAGE_SIZE,
): TeamSharePaging {
  const content = Array.isArray(data?.content) ? data.content : []
  const seen = new Set(paging.items.map((s) => s.experienceId))
  const items = [...paging.items]
  for (const share of content) {
    if (seen.has(share.experienceId)) continue
    seen.add(share.experienceId)
    items.push(share)
  }
  return {
    items,
    nextPage: paging.nextPage + 1,
    total: data?.totalElements ?? items.length,
    ended: content.length < size,
  }
}

/** "더 보기"를 보일지: 서버 끝에 닿지 않았고, 서버가 알려 준 전체 개수에 아직 못 미치는 쪽까지만 요청했을 때. */
export function hasMoreShares(paging: TeamSharePaging, size: number = SHARE_PAGE_SIZE): boolean {
  return !paging.ended && paging.nextPage * size < paging.total
}

/**
 * 알림으로 특정 공유 한 줄(experienceId)을 보러 왔을 때, 지금까지 받은 쪽에 그 줄이 없고 아직 받을 쪽이 남았으면 true.
 * 그러면 화면이 "더 보기"를 누르지 않아도 다음 쪽을 이어서 받아 그 줄까지 찾아간다.
 */
export function needsMoreSharesFor(
  paging: TeamSharePaging,
  experienceId: number | null | undefined,
  size: number = SHARE_PAGE_SIZE,
): boolean {
  if (experienceId == null) return false
  if (paging.items.some((s) => s.experienceId === experienceId)) return false
  return hasMoreShares(paging, size)
}
