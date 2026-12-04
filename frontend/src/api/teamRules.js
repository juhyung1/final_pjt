// JL11 팀 초대·작업 피드백의 화면 규칙 (순수 함수만 둔다. 네트워크·화면 코드는 teams.js 와 각 화면에 있다).
// 서버 규칙(백엔드 TeamDtos·TeamService·FeedbackService)과 같은 값을 쓰고, node 테스트(tests/team-rules.test.mjs)가 직접 불러 확인한다.

export const TEAM_NAME_MAX = 30
export const FEEDBACK_MAX = 500
export const INVITE_CODE_LENGTH = 8
export const TEAM_CAPACITY = 10
// 헷갈리는 0·O·1·I 를 뺀 32종 (서버 TeamDtos.CODE_ALPHABET 과 같다)
export const INVITE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const WITHDRAWN_NICKNAME = '탈퇴한 사용자'

/** 입력한 초대 코드를 서버에 보낼 모양으로: 앞뒤 공백을 지우고 대문자로 바꾼다. */
export function normalizeInviteCode(input) {
  return String(input ?? '')
    .trim()
    .toUpperCase()
}

/** 초대 코드가 형식에 맞는지(8자, 허용 글자). 맞으면 빈 문자열, 아니면 안내 문구. */
export function validateInviteCode(input) {
  const code = normalizeInviteCode(input)
  if (!code) return '초대 코드를 적어 주세요.'
  if (code.length !== INVITE_CODE_LENGTH || [...code].some((ch) => !INVITE_CODE_ALPHABET.includes(ch))) {
    return '초대 코드는 영문 대문자와 숫자 8자예요. (0·O·1·I 는 쓰지 않아요)'
  }
  return ''
}

/** 팀 이름 검사. 서버는 앞뒤 공백을 지운 뒤 1~30자를 본다. */
export function validateTeamName(input) {
  const name = String(input ?? '').trim()
  if (!name) return '팀 이름을 적어 주세요.'
  if ([...name].length > TEAM_NAME_MAX) return `팀 이름은 ${TEAM_NAME_MAX}자까지 쓸 수 있어요.`
  return ''
}

/** 피드백 글 검사. 1~500자. */
export function validateFeedbackBody(input) {
  const body = String(input ?? '')
  if (!body.trim()) return '피드백을 적어 주세요.'
  if ([...body].length > FEEDBACK_MAX) return `피드백은 ${FEEDBACK_MAX}자까지 쓸 수 있어요.`
  return ''
}

// 서버 오류 코드 → 화면 문구. 서버 message 가 있어도 이 표를 먼저 쓴다(같은 코드는 어느 화면에서나 같은 문구).
export const TEAM_ERROR_MESSAGES = {
  ALREADY_IN_TEAM: '이미 팀이 있어요. 한 사람은 한 팀에만 들 수 있어요.',
  TEAM_FULL: `정원이 찼어요. 한 팀은 ${TEAM_CAPACITY}명까지예요.`,
  INVITE_CODE_NOT_FOUND: '코드를 찾을 수 없어요. 팀원에게 다시 확인해 보세요.',
  NOT_IN_TEAM: '아직 팀이 없어요. 팀을 만들거나 초대 코드로 합류해 주세요.',
  ALREADY_SHARED: '이미 팀에 공유한 기록이에요.',
  EXPERIENCE_NOT_FOUND: '기록을 찾을 수 없어요. 지워졌거나 팀에 공유되지 않은 기록이에요.',
  FEEDBACK_NOT_FOUND: '피드백을 찾을 수 없어요. 이미 지워졌을 수 있어요.',
  OWN_EXPERIENCE: '내 기록에는 피드백을 쓸 수 없어요.',
  NOT_AUTHOR: '피드백은 쓴 사람만 지울 수 있어요.',
  NOT_OWNER: '기록 주인만 채택할 수 있어요.',
}

/** toApiError 결과를 화면 문구로. 표에 없는 코드는 서버 message 를 그대로 쓴다. */
export function teamErrorMessage(apiError) {
  return TEAM_ERROR_MESSAGES[apiError?.code] ?? apiError?.message ?? '요청을 처리하지 못했어요.'
}

/** 채택한 피드백만 (S-08 "채택한 피드백"). 점수·근거 계산과는 무관한 표시용이다. */
export function adoptedFeedbacks(items = []) {
  return items.filter((item) => item.adopted)
}

/** 공유된 작업 한 줄에서 피드백을 쓸 수 있는지. 내 작업에는 쓰지 못하고(서버 403) 채택은 S-08 에서 한다. */
export function canWriteFeedback(share) {
  return share?.mine === false
}

/** 피드백 목록 한 건의 버튼 상태. 지우기는 쓴 사람만, 채택은 기록 주인만 한다. */
export function feedbackActions(item, { isOwner }) {
  return { canDelete: item.mine === true, canAdopt: isOwner === true }
}

/** 팀원 수 문구. 예: "3명 / 최대 10명" */
export function memberCountLabel(count) {
  return `${count}명 / 최대 ${TEAM_CAPACITY}명`
}
