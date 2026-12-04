import assert from 'node:assert/strict'
import test from 'node:test'
import {
  FEEDBACK_MAX,
  INVITE_CODE_ALPHABET,
  TEAM_CAPACITY,
  TEAM_ERROR_MESSAGES,
  TEAM_NAME_MAX,
  adoptedFeedbacks,
  canWriteFeedback,
  feedbackActions,
  memberCountLabel,
  normalizeInviteCode,
  teamErrorMessage,
  validateFeedbackBody,
  validateInviteCode,
  validateTeamName,
} from '../src/api/teamRules.js'

test('초대 코드 글자는 헷갈리는 0·O·1·I 를 뺀 32종이다', () => {
  assert.equal(INVITE_CODE_ALPHABET.length, 32)
  assert.equal(new Set(INVITE_CODE_ALPHABET).size, 32)
  for (const ch of '0O1I') assert.ok(!INVITE_CODE_ALPHABET.includes(ch), `${ch} 가 들어 있다`)
})

test('초대 코드는 앞뒤 공백을 지우고 대문자로 바꿔 보낸다', () => {
  assert.equal(normalizeInviteCode('  abcd2345 '), 'ABCD2345')
  assert.equal(normalizeInviteCode(null), '')
  assert.equal(normalizeInviteCode(undefined), '')
})

test('초대 코드 검사: 8자·허용 글자만 통과하고 소문자 입력도 받는다', () => {
  assert.equal(validateInviteCode('ABCD2345'), '')
  assert.equal(validateInviteCode(' abcd2345 '), '')
  assert.match(validateInviteCode(''), /적어 주세요/)
  assert.match(validateInviteCode('   '), /적어 주세요/)
  for (const bad of ['ABC', 'ABCDEFGHJ', 'ABCDEFG0', 'ABCDEFGO', 'ABCDEFG1', 'ABCDEFGI', 'ABCD EFG', 'ABCD-234']) {
    assert.match(validateInviteCode(bad), /8자/, `${bad} 는 거절돼야 한다`)
  }
})

test('팀 이름 검사: 앞뒤 공백을 뺀 1~30자 (글자 수는 이모지도 한 글자)', () => {
  assert.equal(validateTeamName('백엔드 스터디'), '')
  assert.equal(validateTeamName('가'.repeat(TEAM_NAME_MAX)), '')
  assert.equal(validateTeamName('  ' + '가'.repeat(TEAM_NAME_MAX) + '  '), '') // 서버는 공백을 지운 뒤 센다
  assert.equal(validateTeamName('😀'.repeat(TEAM_NAME_MAX)), '')
  assert.match(validateTeamName(''), /적어 주세요/)
  assert.match(validateTeamName('   '), /적어 주세요/)
  assert.match(validateTeamName('가'.repeat(TEAM_NAME_MAX + 1)), /30자/)
})

test('피드백 검사: 공백뿐이면 거절, 500자까지 통과', () => {
  assert.equal(validateFeedbackBody('테스트 범위가 궁금해요.'), '')
  assert.equal(validateFeedbackBody('가'.repeat(FEEDBACK_MAX)), '')
  assert.match(validateFeedbackBody(''), /적어 주세요/)
  assert.match(validateFeedbackBody(' \n '), /적어 주세요/)
  assert.match(validateFeedbackBody('가'.repeat(FEEDBACK_MAX + 1)), /500자/)
})

test('서버가 내는 팀 오류 코드마다 화면 문구가 있다', () => {
  const codes = [
    'ALREADY_IN_TEAM', 'TEAM_FULL', 'INVITE_CODE_NOT_FOUND', 'NOT_IN_TEAM', 'ALREADY_SHARED',
    'EXPERIENCE_NOT_FOUND', 'FEEDBACK_NOT_FOUND', 'OWN_EXPERIENCE', 'NOT_AUTHOR', 'NOT_OWNER',
  ]
  for (const code of codes) assert.ok(TEAM_ERROR_MESSAGES[code], `${code} 문구가 없다`)
  assert.match(teamErrorMessage({ code: 'TEAM_FULL', message: 'server' }), /정원/)
  assert.match(teamErrorMessage({ code: 'INVITE_CODE_NOT_FOUND' }), /코드를 찾을 수 없어요/)
  assert.match(teamErrorMessage({ code: 'ALREADY_IN_TEAM' }), /이미 팀이 있어요/)
})

test('표에 없는 오류는 서버 message, 그것도 없으면 기본 문구', () => {
  assert.equal(teamErrorMessage({ code: 'SOMETHING', message: '서버 문구' }), '서버 문구')
  assert.equal(teamErrorMessage({ code: 'SOMETHING' }), '요청을 처리하지 못했어요.')
  assert.equal(teamErrorMessage(null), '요청을 처리하지 못했어요.')
})

test('채택한 피드백만 모은다', () => {
  const items = [
    { id: 1, adopted: true },
    { id: 2, adopted: false },
    { id: 3, adopted: true },
  ]
  assert.deepEqual(adoptedFeedbacks(items).map((i) => i.id), [1, 3])
  assert.deepEqual(adoptedFeedbacks([]), [])
  assert.deepEqual(adoptedFeedbacks(undefined), [])
})

test('내 작업에는 피드백을 쓰지 못하고 남의 작업에는 쓴다', () => {
  assert.equal(canWriteFeedback({ mine: true }), false)
  assert.equal(canWriteFeedback({ mine: false }), true)
  assert.equal(canWriteFeedback(undefined), false)
})

test('지우기는 쓴 사람만, 채택은 기록 주인만 보인다', () => {
  assert.deepEqual(feedbackActions({ mine: true }, { isOwner: false }), { canDelete: true, canAdopt: false })
  assert.deepEqual(feedbackActions({ mine: false }, { isOwner: true }), { canDelete: false, canAdopt: true })
  assert.deepEqual(feedbackActions({ mine: false }, { isOwner: false }), { canDelete: false, canAdopt: false })
})

test('팀원 수 문구에 정원이 들어간다', () => {
  assert.equal(TEAM_CAPACITY, 10)
  assert.equal(memberCountLabel(3), '3명 / 최대 10명')
})
