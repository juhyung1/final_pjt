// JL11 팀 초대·작업 피드백 API (S-30 팀, S-08 경험 상세의 팀 공유 카드).
// 경로·응답은 API 명세 v1.3 2.13절과 백엔드 TeamDtos 를 따른다. 규칙(길이·오류 문구)은 teamRules.ts 에 있다.
// 피드백 작성자 author 는 { id, nickname, withdrawn, left } 이다. 게시판의 normalizeAuthor 를 그대로 쓰고(탈퇴한 사용자는 링크 없음),
// 팀을 나간 작성자(left)는 Feedback.authorLeft 로 따로 둔다(authorLeftOf).
import http, { toApiError } from './http'
import { normalizeAuthor } from './posts'
import { authorLeftOf, isTeamBody } from './teamRules'
import type {
  Feedback,
  FeedbackList,
  RawFeedback,
  RawFeedbackList,
  RawTeam,
  RawTeamShare,
  RawTeamSharePage,
  Team,
  TeamShare,
  TeamSharePage,
  TeamShareParams,
} from '@/types/team'

export * from './teamRules'

function normalizeTeam(data: RawTeam): Team {
  return {
    id: data.id,
    name: data.name ?? '',
    inviteCode: data.inviteCode ?? '',
    memberCount: data.memberCount ?? data.members?.length ?? 0,
    members: (data.members ?? []).map((m) => ({
      id: m.id,
      nickname: m.nickname ?? '',
      me: m.me === true,
    })),
  }
}

function normalizeShare(item: RawTeamShare): TeamShare {
  return {
    experienceId: item.experienceId,
    owner: { id: item.owner?.id ?? null, nickname: item.owner?.nickname ?? '' },
    doneDate: item.doneDate ?? '',
    type: item.type ?? '',
    task: item.task ?? '',
    competencies: (item.competencies ?? []).map((t) => ({
      competencyId: t.competencyId,
      name: t.name ?? '',
      level: t.level ?? null,
    })),
    feedbackCount: item.feedbackCount ?? 0,
    mine: item.mine === true,
  }
}

export function normalizeFeedback(item: RawFeedback): Feedback {
  return {
    id: item.id,
    author: normalizeAuthor(item.author),
    authorLeft: authorLeftOf(item.author),
    body: item.body ?? '',
    adopted: item.adopted === true,
    createdAt: item.createdAt ?? null,
    mine: item.mine === true,
    updatedAt: item.updatedAt ?? null,
  }
}

/**
 * GET /teams/me. 팀이 없으면 null 을 돌려준다 → 화면이 팀 만들기·합류를 보인다. 그 밖의 오류는 던진다.
 * 서버는 팀이 없으면 200 과 빈 본문을 준다. 예전 서버(404 NOT_IN_TEAM)도 같은 null 로 읽어, 프론트와 백엔드를 어느 쪽이 먼저 배포해도 된다.
 */
export async function getMyTeam(): Promise<Team | null> {
  try {
    const { data } = await http.get<RawTeam | '' | null>('/teams/me')
    return isTeamBody(data) ? normalizeTeam(data as RawTeam) : null
  } catch (e) {
    const err = toApiError(e)
    if (err.status === 404 && err.code === 'NOT_IN_TEAM') return null
    throw e
  }
}

/** POST /teams → 201 팀. 이미 팀이 있으면 409 ALREADY_IN_TEAM */
export async function createTeam(name: string): Promise<Team> {
  const { data } = await http.post<RawTeam>('/teams', { name: name.trim() })
  return normalizeTeam(data)
}

/** POST /teams/join → 200 팀. 404 INVITE_CODE_NOT_FOUND · 409 ALREADY_IN_TEAM·TEAM_FULL */
export async function joinTeam(inviteCode: string): Promise<Team> {
  const { data } = await http.post<RawTeam>('/teams/join', { inviteCode })
  return normalizeTeam(data)
}

/** POST /users/{id}/team-invitation → 204. 상대에게 초대 알림이 간다. 409 ALREADY_INVITED·INVITEE_IN_TEAM·TEAM_FULL */
export async function inviteToTeam(userId: number): Promise<void> {
  await http.post(`/users/${userId}/team-invitation`)
}

/** POST /team-invitations/{알림 id}/accept → 200 합류한 팀. 409 ALREADY_IN_TEAM·TEAM_FULL·INVITATION_EXPIRED */
export async function acceptInvitation(id: number): Promise<Team> {
  const { data } = await http.post<RawTeam>(`/team-invitations/${id}/accept`)
  return normalizeTeam(data)
}

/** DELETE /team-invitations/{알림 id} → 204. 거절하면 초대 알림이 지워진다. */
export async function declineInvitation(id: number): Promise<void> {
  await http.delete(`/team-invitations/${id}`)
}

/** DELETE /teams/me/membership → 204 (이미 팀이 없어도 204) */
export async function leaveTeam(): Promise<void> {
  await http.delete('/teams/me/membership')
}

/** GET /teams/me/shares?page=&size= — 내 팀에 공유된 경험, 최근 공유 순. 팀이 없으면 404 NOT_IN_TEAM */
export async function listShares(params: TeamShareParams): Promise<TeamSharePage> {
  const { data } = await http.get<RawTeamSharePage>('/teams/me/shares', { params })
  return { ...data, content: (data.content ?? []).map(normalizeShare) }
}

/** POST /teams/me/shares → 201. 팀 없음 404 NOT_IN_TEAM · 남의 경험 404 EXPERIENCE_NOT_FOUND · 중복 409 ALREADY_SHARED */
export async function shareExperience(experienceId: number | string): Promise<void> {
  await http.post('/teams/me/shares', { experienceId: Number(experienceId) })
}

/** DELETE /teams/me/shares/{experienceId} → 204 (이미 꺼져 있어도 204) */
export async function unshareExperience(experienceId: number | string): Promise<void> {
  await http.delete(`/teams/me/shares/${experienceId}`)
}

/** GET /experiences/{id}/feedbacks → { shared, items }. 주인·같은 팀 팀원만, 그 밖은 404 EXPERIENCE_NOT_FOUND */
export async function listFeedbacks(experienceId: number | string): Promise<FeedbackList> {
  const { data } = await http.get<RawFeedbackList>(`/experiences/${experienceId}/feedbacks`)
  return { shared: data.shared === true, items: (data.items ?? []).map(normalizeFeedback) }
}

/** POST /experiences/{id}/feedbacks → 201 피드백. 내 기록 403 OWN_EXPERIENCE · 공유 안 된 경험 404 */
export async function createFeedback(
  experienceId: number | string,
  body: string,
): Promise<Feedback> {
  const { data } = await http.post<RawFeedback>(`/experiences/${experienceId}/feedbacks`, {
    body: body.trim(),
  })
  return normalizeFeedback(data)
}

/**
 * PATCH /feedbacks/{id} → 200 피드백(12/21). 쓴 사람만(403 NOT_AUTHOR), 채택된 것은 409 FEEDBACK_ADOPTED,
 * 팀을 나갔거나 공유가 꺼졌으면 404 FEEDBACK_NOT_FOUND
 */
export async function updateFeedback(id: number, body: string): Promise<Feedback> {
  const { data } = await http.patch<RawFeedback>(`/feedbacks/${id}`, { body: body.trim() })
  return normalizeFeedback(data)
}

/** DELETE /feedbacks/{id} → 204. 쓴 사람만 (403 NOT_AUTHOR) */
export async function deleteFeedback(id: number): Promise<void> {
  await http.delete(`/feedbacks/${id}`)
}

/** POST /feedbacks/{id}/adoption → 200 피드백. 기록 주인만 (403 NOT_OWNER) */
export async function adoptFeedback(id: number): Promise<Feedback> {
  const { data } = await http.post<RawFeedback>(`/feedbacks/${id}/adoption`)
  return normalizeFeedback(data)
}

/** DELETE /feedbacks/{id}/adoption → 204 (채택돼 있지 않아도 204) */
export async function unadoptFeedback(id: number): Promise<void> {
  await http.delete(`/feedbacks/${id}/adoption`)
}
