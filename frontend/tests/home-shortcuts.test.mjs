import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { buildShortcuts } from '../src/features/home/homeShortcuts.ts'

test('바로가기는 8칸이고 내 팀·챌린지 링크를 가진다', () => {
  const list = buildShortcuts(0)
  assert.equal(list.length, 8)
  assert.equal(list.length % 4, 0)
  assert.deepEqual(list.find((s) => s.title === '내 팀')?.to, { name: 'Team' })
  assert.deepEqual(list.find((s) => s.title === '챌린지')?.to, { name: 'ChallengeList' })
})

test('맞춤 공고 건수는 있을 때만 문구에 붙는다', () => {
  assert.match(buildShortcuts(3).find((s) => s.title === '채용 공고').text, /3건/)
  assert.doesNotMatch(buildShortcuts(0).find((s) => s.title === '채용 공고').text, /건/)
})

test('체크아웃 카드와 실험실 목록에 챌린지 안내 문구가 있다', () => {
  const card = readFileSync(new URL('../src/features/home/components/HomeCheckinCard.vue', import.meta.url), 'utf8')
  assert.match(card, /챌린지 보러 가기/)
  assert.match(card, /name: 'ChallengeList'/)
  const lab = readFileSync(new URL('../src/features/challenge/labTabs.ts', import.meta.url), 'utf8')
  assert.match(lab, /label: '챌린지'/)
  assert.doesNotMatch(lab, /함께 도전/)
})
