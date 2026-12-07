import assert from 'node:assert/strict'
import test from 'node:test'
import {
  skillTagDecideMessage,
  toSkillTagView,
  toRestoredSkillTagView,
} from '../src/features/experience/skillTagRules.ts'

const item = (id, competencyId, decision, rank) => ({
  id,
  competencyId,
  competencyName: `역량${competencyId}`,
  suggestedLevel: 2,
  reason: `이유${id}`,
  rank,
  decision,
  decidedAt: null,
})
const raw = (items, extra = {}) => ({ experienceRevision: 1, jobId: 7, stale: false, items, ...extra })
const none = () => false

test('추천은 rank 순서로 칩이 되고 결정 값이 칩 상태가 된다', () => {
  const view = toSkillTagView(
    raw([item(12, 3, 'REJECTED', 3), item(10, 1, 'PENDING', 1), item(11, 2, 'ACCEPTED', 2)]),
    (id) => id === 2,
  )
  assert.deepEqual(
    view.items.map((i) => [i.id, i.state]),
    [
      [10, 'suggested'],
      [11, 'confirmed'],
      [12, 'excluded'],
    ],
  )
  assert.deepEqual(view.items[0].competency, { id: 1, name: '역량1' })
  assert.equal(view.items[0].level, 2)
  assert.equal(view.items[0].reason, '이유10')
  assert.equal(view.isStale, false)
})

test('수락한 추천의 태그를 폼에서 뺐으면 칩에서도 뺀다', () => {
  const view = toSkillTagView(raw([item(1, 1, 'ACCEPTED', 1), item(2, 2, 'PENDING', 2)]), none)
  assert.deepEqual(
    view.items.map((i) => i.id),
    [2],
  )
})

test('이번 작업이 추천을 남기지 못해 서버가 예전 작업 추천을 주면 비어 있는 것으로 본다', () => {
  const stale = raw([item(1, 1, 'PENDING', 1)], { jobId: 5 })
  assert.deepEqual(toSkillTagView(stale, none, 7).items, [])
  assert.equal(toSkillTagView(stale, none, 5).items.length, 1)
  assert.equal(toSkillTagView(stale, none).items.length, 1)
})

test('추천을 받은 적이 없으면 빈 목록이고 stale 은 서버 값을 따른다', () => {
  assert.deepEqual(toSkillTagView(raw([], { jobId: null }), none).items, [])
  assert.equal(toSkillTagView(raw([item(1, 1, 'PENDING', 1)], { stale: true }), none).isStale, true)
})

test('수락·거절 오류: STALE·이미 처리는 안내 문구, 나머지는 서버 문구', () => {
  assert.match(skillTagDecideMessage({ code: 'SUGGESTION_STALE', message: 'x' }), /다시 받아/)
  assert.match(skillTagDecideMessage({ code: 'SUGGESTION_ALREADY_DECIDED', message: 'x' }), /이미/)
  assert.equal(skillTagDecideMessage({ code: 'INVALID_LEVEL', message: '서버 문구' }), '서버 문구')
})

test('화면을 열 때: 고쳐진 기록에 PENDING 추천이 남아 있으면 낡은 추천을 그대로 보여 준다(jobId 로 거르지 않는다)', () => {
  const view = toRestoredSkillTagView(
    raw([item(1, 1, 'PENDING', 1), item(2, 2, 'ACCEPTED', 2), item(3, 3, 'REJECTED', 3)], { stale: true }),
    (id) => id === 2,
  )
  assert.equal(view?.isStale, true)
  assert.deepEqual(
    view?.items.map((i) => [i.id, i.state]),
    [
      [1, 'suggested'],
      [2, 'confirmed'],
      [3, 'excluded'],
    ],
  )
})

test('화면을 열 때: 기록이 그대로여도 PENDING 추천이 있으면 칩으로 보여 주고 잠그지 않는다', () => {
  const view = toRestoredSkillTagView(
    raw([item(1, 1, 'PENDING', 1), item(2, 2, 'REJECTED', 2)]),
    none,
  )
  assert.equal(view?.isStale, false)
  assert.deepEqual(
    view?.items.map((i) => [i.id, i.state]),
    [
      [1, 'suggested'],
      [2, 'excluded'],
    ],
  )
})

test('화면을 열 때: PENDING 이 없으면 stale 이어도 추천 영역을 두지 않는다', () => {
  assert.equal(toRestoredSkillTagView(raw([item(1, 1, 'ACCEPTED', 1)]), (id) => id === 1), null)
  assert.equal(toRestoredSkillTagView(raw([item(1, 1, 'REJECTED', 1)], { stale: true }), none), null)
  assert.equal(toRestoredSkillTagView(raw([], { stale: true, jobId: null }), none), null)
  assert.equal(toRestoredSkillTagView(raw([], { jobId: null }), none), null)
})
