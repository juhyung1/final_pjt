// 팀 초대·작업 피드백(JL11)의 mock 응답. adapter.js 가 불러 쓴다. 모두 가짜 값이다.
// 규칙(404·409·403 과 응답 모양)은 순수 모듈 teamStore.js 에 있고, 여기서는 경험 mock 과 가짜 사용자를 이어 준다.
//
// 처음 상태: 팀이 없다(→ S-30 이 팀 만들기·합류를 보인다). 가짜 초대 코드 TESTTEAM 으로 합류해 볼 수 있고,
// FULLTEAM 은 정원(10명)이 찬 팀이라 합류하면 409 TEAM_FULL 이다.
// TESTTEAM 에 합류해 내 기록(5번)을 공유하면 팀원 둘과 탈퇴한 사용자 한 명, 팀을 나간 팀원 한 명의 피드백이 달려 채택을 해 볼 수 있다.
import { peekExperienceData } from './experiences'
import { findMockInvitation, removeMockInvitation } from './notifications'
import { createTeamStore } from './teamStore'

const users = {
  1: { nickname: '테스트운영자', active: true },
  2: { nickname: '테스트사용자', active: true },
  // 팔로우 mock(follows.js)의 회원들: 공개 프로필에서 팀 초대를 해 볼 수 있다
  3: { nickname: '민지', active: true },
  4: { nickname: '지훈', active: true },
  5: { nickname: '서연', active: true },
  6: { nickname: '도윤', active: true },
  8: { nickname: '탈퇴한 사용자', active: false },
  9: { nickname: '다른사용자(테스트)', active: true },
  11: { nickname: '또다른사용자(테스트)', active: true },
  12: { nickname: '나간팀원(테스트)', active: true }, // TESTTEAM 의 팀원이 아니다 → 피드백에 "(나간 팀원)"
}
for (let id = 21; id <= 30; id++)
  users[id] = { nickname: `정원 채움 ${id - 20}(테스트)`, active: true }

// 다른 팀원의 기록 (경험 mock 에는 없다)
const otherExperiences = [
  {
    id: 101,
    ownerId: 9,
    doneDate: '2026-11-30',
    type: 'PROJECT',
    task: '(테스트) 로그인 API 의 오류 응답 형식을 코드·메시지 두 칸으로 통일했어요.',
    competencies: [
      { competencyId: 1, name: 'REST API 설계', level: 2 },
      { competencyId: 8, name: '문서 작성', level: 1 },
    ],
  },
  {
    id: 102,
    ownerId: 11,
    doneDate: '2026-11-27',
    type: 'CLASS',
    task: '(테스트) 수업에서 주문·고객 테이블을 조인하는 쿼리를 작성했어요.',
    competencies: [{ competencyId: 2, name: 'SQL 작성', level: 1 }],
  },
]

function lookupExperience(id, viewerId) {
  const other = otherExperiences.find((e) => e.id === id)
  if (other) return other
  // 경험 mock 의 기록은 로그인한 사람의 것이다(경험 mock 은 사용자를 가르지 않는다).
  const { experiences, competencies } = peekExperienceData()
  const mine = experiences.find((e) => e.id === id)
  if (!mine) return null
  return {
    id: mine.id,
    ownerId: viewerId,
    doneDate: mine.doneDate,
    type: mine.type,
    task: mine.task,
    competencies: mine.competencies.map((t) => ({
      competencyId: t.competencyId,
      name: competencies.find((c) => c.id === t.competencyId)?.displayName ?? '',
      level: t.level,
    })),
  }
}

// 내 기록(5번)을 TESTTEAM 에 처음 공유하면 팀원 둘, 탈퇴한 사용자 한 명, 팀을 나간 팀원 한 명의 피드백이 달린다(채택 연습용)
const shareSeeds = {
  TESTTEAM: {
    5: [
      {
        authorId: 9,
        body: '(테스트) 필터 조건을 합치는 부분이 궁금해요. 테스트는 어떻게 했나요?',
        createdAt: '2026-12-03T09:00:00',
      },
      {
        authorId: 11,
        body: '(테스트) 응답 형식을 팀과 맞춘 점이 좋아 보여요.',
        createdAt: '2026-12-03T09:30:00',
      },
      {
        authorId: 8,
        body: '(테스트) 탈퇴한 팀원이 남긴 피드백이에요.',
        createdAt: '2026-12-03T10:00:00',
      },
      {
        authorId: 12,
        body: '(테스트) 팀을 나간 팀원이 남긴 피드백이에요.',
        createdAt: '2026-12-03T10:30:00',
      },
    ],
  },
}

// 초대장은 알림 한 건이다. 알림 mock 은 로그인한 회원 것만 있으므로, 다른 회원에게 보낸 초대는 보냈다는 표시만 남긴다.
const sentInvitations = new Set()
const invitations = {
  sent: (teamId, userId) => sentInvitations.has(`${teamId}:${userId}`),
  send: (team, userId) => sentInvitations.add(`${team.id}:${userId}`),
  find: (id) => findMockInvitation(id),
  remove: removeMockInvitation,
}

const store = createTeamStore({ lookupExperience, users, shareSeeds, invitations })

/**
 * 맞는 요청이 없으면 null. 맞으면 { status, data }.
 * @param {{ method: string, url: string, params?: object, body: object, user: {id: number}|null }} req
 */
export function handleTeamRequest({ method, url, params, body, user }) {
  return store.handle({ method, url, params, body, userId: user?.id ?? null })
}
