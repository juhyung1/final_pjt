import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  FEEDBACK_MAX,
  LEFT_MEMBER_LABEL,
  INVITE_CODE_ALPHABET,
  SHARE_PAGE_SIZE,
  TEAM_CAPACITY,
  TEAM_ERROR_MESSAGES,
  TEAM_NAME_MAX,
  adoptedFeedbacks,
  authorLeftOf,
  appendSharePage,
  canWriteFeedback,
  emptySharePaging,
  feedbackActions,
  hasMoreShares,
  isTeamBody,
  leaveTeamMessage,
  needsMoreSharesFor,
  memberCountLabel,
  normalizeInviteCode,
  teamErrorMessage,
  validateFeedbackBody,
  validateInviteCode,
  teamShareHint,
  TEAM_LEFT_TOAST,
  validateTeamName,
} from '../src/api/teamRules.ts'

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
  for (const bad of [
    'ABC',
    'ABCDEFGHJ',
    'ABCDEFG0',
    'ABCDEFGO',
    'ABCDEFG1',
    'ABCDEFGI',
    'ABCD EFG',
    'ABCD-234',
  ]) {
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
    'ALREADY_IN_TEAM',
    'TEAM_FULL',
    'INVITE_CODE_NOT_FOUND',
    'NOT_IN_TEAM',
    'ALREADY_SHARED',
    'EXPERIENCE_NOT_FOUND',
    'FEEDBACK_NOT_FOUND',
    'OWN_EXPERIENCE',
    'NOT_AUTHOR',
    'NOT_OWNER',
    'FEEDBACK_ADOPTED',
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
  assert.deepEqual(
    adoptedFeedbacks(items).map((i) => i.id),
    [1, 3],
  )
  assert.deepEqual(adoptedFeedbacks([]), [])
  assert.deepEqual(adoptedFeedbacks(undefined), [])
})

test('내 작업에는 피드백을 쓰지 못하고 남의 작업에는 쓴다', () => {
  assert.equal(canWriteFeedback({ mine: true }), false)
  assert.equal(canWriteFeedback({ mine: false }), true)
  assert.equal(canWriteFeedback(undefined), false)
})

test('고치기·지우기는 쓴 사람만, 채택된 피드백은 고치지 못하고, 채택은 기록 주인만 보인다', () => {
  assert.deepEqual(feedbackActions({ mine: true }, { isOwner: false }), {
    canEdit: true,
    canDelete: true,
    canAdopt: false,
  })
  assert.deepEqual(feedbackActions({ mine: true, adopted: true }, { isOwner: false }), {
    canEdit: false,
    canDelete: true,
    canAdopt: false,
  })
  assert.deepEqual(feedbackActions({ mine: false }, { isOwner: true }), {
    canEdit: false,
    canDelete: false,
    canAdopt: true,
  })
  assert.deepEqual(feedbackActions({ mine: false }, { isOwner: false }), {
    canEdit: false,
    canDelete: false,
    canAdopt: false,
  })
})

test('팀원 수 문구에 정원이 들어간다', () => {
  assert.equal(TEAM_CAPACITY, 10)
  assert.equal(memberCountLabel(3), '3명 / 최대 10명')
})

// ---- 공유 목록 쪽 넘김 ----
// 서버처럼 "최근 공유 순" 배열을 쪽으로 자르는 가짜. 최근 것이 앞에 온다.
function fakeServer(ids) {
  return {
    ids,
    page(page, size) {
      return {
        content: this.ids
          .slice(page * size, page * size + size)
          .map((experienceId) => ({ experienceId })),
        totalElements: this.ids.length,
      }
    },
  }
}

// "더 보기"를 hasMore 가 거짓이 될 때까지 누른다. 요청한 쪽 번호를 모아 돌려준다.
function pressMoreUntilEnd(server, paging, size, beforeEach = () => {}) {
  const requested = []
  while (hasMoreShares(paging, size)) {
    beforeEach(requested.length)
    requested.push(paging.nextPage)
    paging = appendSharePage(paging, server.page(paging.nextPage, size), size)
    assert.ok(requested.length < 20, '끝나지 않고 계속 요청한다')
  }
  return { paging, requested }
}

test('공유 목록: 중간에 공유가 더해져 쪽이 겹쳐도 다음 클릭은 다음 쪽을 부른다', () => {
  const size = 20
  // 최근 순 45건(id 45 → 1). 첫 쪽(20건)을 받은 뒤 새 공유(id 46)가 맨 앞에 더해진다.
  const server = fakeServer(Array.from({ length: 45 }, (_, i) => 45 - i))
  let paging = appendSharePage(emptySharePaging(), server.page(0, size), size)
  assert.equal(paging.items.length, 20)
  assert.equal(paging.nextPage, 1)
  server.ids.unshift(46)

  // 두 번째 쪽은 첫 쪽의 마지막 한 건(id 26)과 겹친다. 겹친 것은 한 번만 남는다.
  paging = appendSharePage(paging, server.page(paging.nextPage, size), size)
  assert.equal(paging.items.length, 39)
  assert.equal(new Set(paging.items.map((s) => s.experienceId)).size, 39)
  assert.equal(paging.nextPage, 2)

  // 중복 제거 뒤 개수(39)로 쪽을 계산하면 floor(39/20)=1 로 같은 쪽을 또 불러 영영 못 나간다. 지금은 2 쪽을 부른다.
  assert.ok(hasMoreShares(paging, size))
  const requested = paging.nextPage
  paging = appendSharePage(paging, server.page(paging.nextPage, size), size)
  assert.equal(requested, 2)
  assert.equal(paging.items.length, 45)
  assert.equal(paging.nextPage, 3)
  assert.equal(hasMoreShares(paging, size), false)
})

test('공유 목록: 겹치거나 빠져 받은 개수가 전체보다 적어도 "더 보기"가 끝나고 같은 쪽을 되풀이하지 않는다', () => {
  const size = 5
  // 17건이 19건(2건 더해짐, 4쪽)이나 14건(3건 빠짐, 3쪽)으로 바뀐다.
  for (const [change, expected] of [
    ['add', [1, 2, 3]],
    ['remove', [1, 2]],
  ]) {
    const server = fakeServer(Array.from({ length: 17 }, (_, i) => 17 - i))
    const first = appendSharePage(emptySharePaging(), server.page(0, size), size)
    if (change === 'add') server.ids.unshift(18, 19)
    else server.ids.splice(0, 3)
    const { paging, requested } = pressMoreUntilEnd(server, first, size)
    assert.deepEqual(requested, expected, `${change}: 남은 쪽을 번호 순서대로 한 번씩 부른다`)
    assert.equal(hasMoreShares(paging, size), false)
    assert.equal(new Set(paging.items.map((s) => s.experienceId)).size, paging.items.length)
  }
})

test('공유 목록: 쪽 번호는 응답이 한 번 올 때마다 하나씩 오르고 빈 쪽이면 끝난다', () => {
  assert.deepEqual(emptySharePaging(), { items: [], nextPage: 0, total: 0, ended: false })
  const empty = appendSharePage(emptySharePaging(), { content: [], totalElements: 0 })
  assert.equal(empty.nextPage, 1)
  assert.equal(hasMoreShares(empty), false)
  // 전체 개수가 알려 준 것보다 쪽이 일찍 비면(그 사이 줄었다) 전체 개수에 못 미쳐도 멈춘다.
  const shrunk = appendSharePage(
    emptySharePaging(),
    { content: [], totalElements: 99 },
    SHARE_PAGE_SIZE,
  )
  assert.equal(hasMoreShares(shrunk), false)
  // totalElements 가 없는 응답은 받은 개수를 전체로 본다.
  const noTotal = appendSharePage(emptySharePaging(), { content: [{ experienceId: 1 }] }, 20)
  assert.equal(noTotal.total, 1)
})

test('팀 나가기 확인 문구: 마지막 팀원이면 채택한 피드백도 지워진다고 알린다', () => {
  assert.match(leaveTeamMessage(1), /마지막 팀원/)
  assert.match(leaveTeamMessage(1), /채택한 피드백도 함께 지워져요/)
  assert.ok(!leaveTeamMessage(1).includes('피드백은 남아요'))
  // 팀원이 더 있으면 팀은 남고 내가 쓴 피드백도 남는다
  assert.match(leaveTeamMessage(3), /내가 쓴 피드백은 팀에 남아요/)
  // 화면의 팀원 수가 오래돼 실제로는 내가 마지막일 수 있으므로, 여러 명으로 보여도 삭제 가능성을 조건부로 경고한다
  assert.match(
    leaveTeamMessage(3),
    /내가 마지막이 되면 팀과 피드백\(채택한 것 포함\)이 함께 지워져요/,
  )
  assert.match(leaveTeamMessage(2), /내가 마지막이 되면/)
})

test('경험 상세 팀 공유 안내: 나 혼자면 팀원을 향해 말하지 않고, 공유를 끈 상태는 그대로다', () => {
  assert.match(teamShareHint('스터디', 1, true), /^지금은 나 혼자예요/)
  assert.ok(!teamShareHint('스터디', 1, true).startsWith('스터디 팀원이'))
  assert.match(teamShareHint('스터디', 3, true), /^스터디 팀원이 이 기록의/)
  assert.equal(teamShareHint('스터디', 1, false), '공유를 켜면 팀원이 피드백을 남길 수 있어요.')
  assert.match(TEAM_LEFT_TOAST.title, /팀에서 나갔어요/)
})

test('알림이 가리키는 공유 줄이 받은 쪽에 없으면 다음 쪽을 이어서 받는다', () => {
  const share = (id) => ({ experienceId: id })
  const page = (ids, total) => ({ content: ids.map(share), totalElements: total })
  const size = 2
  let paging = appendSharePage(emptySharePaging(), page([1, 2], 5), size)
  // 대상이 첫 쪽에 없고 남은 쪽이 있다
  assert.equal(needsMoreSharesFor(paging, 5, size), true)
  // 대상이 이미 받은 쪽에 있으면 더 받지 않는다
  assert.equal(needsMoreSharesFor(paging, 2, size), false)
  // 가리키는 줄이 없는 알림(null)이면 더 받지 않는다
  assert.equal(needsMoreSharesFor(paging, null, size), false)
  paging = appendSharePage(paging, page([3, 4], 5), size)
  assert.equal(needsMoreSharesFor(paging, 5, size), true)
  paging = appendSharePage(paging, page([5], 5), size)
  assert.equal(needsMoreSharesFor(paging, 5, size), false)
  // 끝까지 받았는데도 없으면(공유가 꺼졌다) 더 받지 않는다
  assert.equal(needsMoreSharesFor(paging, 99, size), false)
})

test('authorLeftOf: left 가 true 이고 탈퇴가 아닐 때만 참이다(옛 서버는 값이 없어 거짓)', () => {
  assert.equal(authorLeftOf({ id: 1, left: true, withdrawn: false }), true)
  assert.equal(authorLeftOf({ left: true }), true)
  assert.equal(authorLeftOf({ left: false }), false)
  assert.equal(authorLeftOf({ withdrawn: false }), false) // 옛 서버: left 없음
  assert.equal(authorLeftOf({ left: true, withdrawn: true }), false) // 탈퇴는 탈퇴로만 보인다
  assert.equal(authorLeftOf(null), false)
  assert.equal(authorLeftOf(undefined), false)
  assert.equal(LEFT_MEMBER_LABEL, '(나간 팀원)')
})

test('피드백을 보여 주는 두 곳(목록·채택한 피드백)이 모두 나간 팀원 표시를 쓴다', () => {
  const list = readFileSync(
    new URL('../src/components/team/FeedbackList.vue', import.meta.url),
    'utf8',
  )
  const card = readFileSync(
    new URL('../src/components/team/ExperienceTeamCard.vue', import.meta.url),
    'utf8',
  )
  const api = readFileSync(new URL('../src/api/teams.ts', import.meta.url), 'utf8')
  assert.match(list, /v-if="item\.authorLeft"[^>]*>\{\{ LEFT_MEMBER_LABEL \}\}/)
  assert.match(card, /v-if="item\.authorLeft"[^>]*>\{\{ LEFT_MEMBER_LABEL \}\}/)
  assert.match(api, /authorLeft: authorLeftOf\(item\.author\)/)
})

test('GET /teams/me 본문: 팀 객체만 팀이고 빈 본문·null·그 밖의 값은 팀 없음이다', () => {
  assert.equal(isTeamBody({ id: 3, name: '스터디', members: [] }), true)
  for (const empty of ['', null, undefined, 0, 'null', [], {}]) {
    assert.equal(isTeamBody(empty), false, String(empty))
  }
})

test('getMyTeam 은 본문이 비어도 옛 404 NOT_IN_TEAM 이어도 null 이고, 다른 오류는 던진다', () => {
  const src = readFileSync(new URL('../src/api/teams.ts', import.meta.url), 'utf8')
  const body = src.slice(
    src.indexOf('export async function getMyTeam'),
    src.indexOf('export async function createTeam'),
  )
  assert.match(body, /isTeamBody\(data\) \? normalizeTeam\(data as RawTeam\) : null/)
  assert.match(body, /err\.status === 404 && err\.code === 'NOT_IN_TEAM'\) return null/)
  assert.match(body, /throw e/)
})
