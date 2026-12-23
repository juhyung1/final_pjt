import assert from 'node:assert/strict'
import test from 'node:test'
import { canInviteToTeam } from '../src/api/teamRules.ts'
import { groupGithubLinks } from '../src/api/githubLinkRules.ts'
import { createTeamStore } from '../src/api/mock/teamStore.js'

const member = (id) => ({ id, nickname: `회원${id}`, me: id === 2 })
const team = (ids, memberCount = ids.length) => ({
  id: 1,
  name: '팀',
  inviteCode: 'TESTTEAM',
  memberCount,
  members: ids.map(member),
})

test('팀 초대 버튼: 내 팀이 있고 상대가 팀원이 아니고 자리가 있을 때만', () => {
  assert.equal(canInviteToTeam(null, 3), false)
  assert.equal(canInviteToTeam(team([2, 9]), 3), true)
  assert.equal(canInviteToTeam(team([2, 3]), 3), false)
  assert.equal(canInviteToTeam(team([2], 10), 3), false)
})

test('같은 GitHub 주소는 대소문자와 상관없이 한 줄로 묶고 순서를 지킨다', () => {
  const raw = (id, url, experienceId) => ({
    id,
    url,
    kind: 'REPO',
    owner: 'octo',
    repo: 'demo',
    number: null,
    experienceId,
    experienceTitle: `경험 ${experienceId}`,
  })
  const groups = groupGithubLinks([
    raw(3, 'https://github.com/octo/demo', 7),
    raw(2, 'https://github.com/octo/other', 7),
    raw(1, 'https://github.com/Octo/Demo', 5),
  ])
  assert.equal(groups.length, 2)
  assert.deepEqual(
    groups[0].experiences.map((e) => e.id),
    [7, 5],
  )
})

test('mock 초대 규칙은 서버와 같다: 중복·내 초대·없는 회원·없는 초대', () => {
  const sent = new Set()
  const boxes = new Map([[50, { teamId: 1 }]])
  const store = createTeamStore({
    lookupExperience: () => null,
    users: { 2: { nickname: 'a', active: true }, 3: { nickname: 'b', active: true } },
    invitations: {
      sent: (teamId, userId) => sent.has(`${teamId}:${userId}`),
      send: (t, userId) => sent.add(`${t.id}:${userId}`),
      find: (id) => boxes.get(id) ?? null,
      remove: (id) => boxes.delete(id),
    },
  })
  const call = (method, url, userId = 2) => store.handle({ method, url, userId })
  assert.equal(call('post', '/users/3/team-invitation').data.code, 'NOT_IN_TEAM')
  assert.equal(call('post', '/team-invitations/50/accept').status, 200)
  assert.equal(call('post', '/team-invitations/50/accept').data.code, 'INVITATION_NOT_FOUND')
  assert.equal(call('post', '/users/2/team-invitation').data.code, 'SELF_INVITE')
  assert.equal(call('post', '/users/99/team-invitation').data.code, 'USER_NOT_FOUND')
  assert.equal(call('post', '/users/3/team-invitation').status, 204)
  assert.equal(call('post', '/users/3/team-invitation').data.code, 'ALREADY_INVITED')
})
