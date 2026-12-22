import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { deletionImpactNotice, loadDeletionImpactNotice } from '../src/utils/deletionImpact.ts'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('인증이 있으면 챌린지 수와 인증 건수를 알리는 문장이 나온다', () => {
  assert.equal(
    deletionImpactNotice({ challengeCertificationCount: 2, challengeCount: 1 }),
    '이 기록으로 인증한 챌린지 1개에서 인증 2건이 함께 사라져요.',
  )
  assert.equal(
    deletionImpactNotice({ challengeCertificationCount: 1, challengeCount: 1 }, '체크아웃'),
    '이 체크아웃으로 인증한 챌린지 1개에서 인증 1건이 함께 사라져요.',
  )
})

test('인증이 0건이거나 값이 없으면 문장을 덧붙이지 않는다', () => {
  assert.equal(deletionImpactNotice({ challengeCertificationCount: 0, challengeCount: 0 }), '')
  assert.equal(deletionImpactNotice(null), '')
  assert.equal(deletionImpactNotice({}), '')
})

test('조회가 실패하면 빈 문장이고 오류를 던지지 않는다', async () => {
  const notice = await loadDeletionImpactNotice(() => Promise.reject(new Error('500')))
  assert.equal(notice, '')
  const ok = await loadDeletionImpactNotice(() =>
    Promise.resolve({ challengeCertificationCount: 3, challengeCount: 2 }),
  )
  assert.match(ok, /챌린지 2개에서 인증 3건/)
})

test('삭제 확인창: 조회를 기다리지 않고 기존 문장 뒤에 안내를 덧붙인다', () => {
  const detail = read('src/features/experience/composables/useExperienceDetail.ts')
  assert.match(detail, /지운 기록은 되돌릴 수 없고, 관련 분석을 다시 해야 해요\./)
  assert.match(detail, /void impact\.load\(\(\) => getExperienceDeletionImpact\(targetId\)\)/)
  const view = read('src/views/record/ExperienceDetailView.vue')
  assert.match(view, /:message="detail\.deleteMessage\.value"/)
  assert.match(view, /:message="checkins\.deleteMessage\.value"/)
  const actions = read('src/features/experience/composables/useCheckinActions.ts')
  assert.match(actions, /getCheckinDeletionImpact\(checkin\.id\), '체크아웃'/)
  const composable = read('src/features/experience/composables/useDeletionImpactNotice.ts')
  assert.match(composable, /if \(mine === seq\) notice\.value = text/)
})

test('삭제 영향 조회는 실패해도 전역 오류 토스트를 띄우지 않는다(덤 안내)', () => {
  const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8')
  for (const [file, path] of [
    ['api/experiences.ts', '/experiences/'],
    ['api/checkins.ts', '/checkins/'],
  ]) {
    const src = read(file)
    const i = src.indexOf(`${path}${'${id}'}/deletion-impact`)
    assert.ok(i > 0, file)
    assert.match(src.slice(i, i + 120), /skipErrorToast: true/, file)
  }
})
