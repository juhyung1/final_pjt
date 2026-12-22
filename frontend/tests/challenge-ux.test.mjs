import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('챌린지 목록: 빈 화면이 챌린지는 운영자가 연다는 이유를 말한다', () => {
  const src = read('src/views/challenge/ChallengeListView.vue')
  assert.match(src, /챌린지는 운영자가 열어요/)
  assert.match(src, /:message="emptyMessageOf\(period\)"[\s\S]*selectPeriod\(''\)">전체 보기/)
})

test('인증하기 카드: 참여 전·잠긴 상태에는 토글과 후보 없이 안내만 보인다', () => {
  const card = read('src/features/challenge/components/ChallengeCertifyCard.vue')
  assert.match(card, /<form v-if="canCertify"/)
  assert.match(card, /<p v-if="lockedReason"/)
  const detail = read('src/features/challenge/composables/useChallengeDetail.ts')
  assert.match(detail, /참여하면 체크아웃·실험 중 하나를 골라 인증할 수 있어요\./)
})

test('인증하기 카드: 체크아웃 후보가 비면 기간과 이유를 알린다', () => {
  const card = read('src/features/challenge/components/ChallengeCertifyCard.vue')
  assert.match(card, /안에 남긴 체크아웃만 인증할 수 있어요/)
  assert.match(read('src/views/challenge/ChallengeDetailView.vue'), /:start-date="challenge\.startDate"/)
})

test('인증 내역: 취소는 확인창을 거친 뒤에만 내보낸다', () => {
  const src = read('src/features/challenge/components/ChallengeCertList.vue')
  assert.match(src, /@click="askUncertify\(cert\)"/)
  assert.doesNotMatch(src, /@click="\$emit\('uncertify'/)
  assert.match(src, /<BaseConfirm[\s\S]*@confirm="confirmUncertify"/)
  assert.match(src, /emit\('uncertify', cert\)/)
})

test('체크아웃 후보 라벨은 경험 제목을 먼저 쓰고 없으면 할 일을 쓴다', () => {
  const src = read('src/api/challengeView.ts')
  assert.match(src, /tasks\.set\(e\.id, e\.title\?\.trim\(\) \|\| e\.task\)/)
})
