import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

// 12/21 QA 8번: 관심 공고로 저장해도 원래 공고에 저장 표시가 남지 않았다(상세 버튼은 방금 저장한 화면에서만 "관심 공고 ✓", 목록 카드는 표시 없음).
// 서버가 목록·상세에 scrapped 를 주고, 화면은 그 값으로 표시한다. 표시는 체크 글자 없이 "관심 공고 저장됨"이다(WT-07). api·mock 파일은 http 를 끌어와 시험에서 바로 읽지 못해 글자로 확인한다.
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('공고 응답의 scrapped 는 서버가 true 를 줄 때만 true 다', () => {
  assert.match(read('../src/api/postings.ts'), /scrapped: item\.scrapped === true,/)
  const types = read('../src/types/posting.ts')
  assert.match(types, /scrapped\?: boolean \| null/)
  assert.match(types, /\n {2}scrapped: boolean\n/)
})

test('상세의 저장 버튼은 이미 저장한 공고·방금 저장·이미 있음(409) 모두 "관심 공고 저장됨"이다', () => {
  const form = read('../src/features/posting/composables/useScrapForm.ts')
  // 12/21 QA 2차 4번: 방금 취소했으면(localScrapId === null) 서버가 준 scrapped 보다 이 화면의 취소를 따른다.
  assert.match(form, /posting\.value\?\.scrapped === true \|\| result\.value !== null/)
  assert.match(form, /return \{[^}]*\bisSaved\b[^}]*\}/)
  const view = read('../src/views/job/PostingDetailView.vue')
  assert.match(view, /:is-saved="scrap\.isSaved\.value"/)
  assert.doesNotMatch(view, /:is-saved="scrap\.result\.value === 'saved'"/)
})

test('목록 카드는 내가 저장한 공고에 "관심 공고 저장됨" 칩을 붙인다', () => {
  const card = read('../src/components/posting/PostingCard.vue')
  assert.match(
    card,
    /<BaseChip v-if="posting\.scrapped" tone="success" shape="pill">관심 공고 저장됨<\/BaseChip>/,
  )
})

test('완료를 뜻하는 체크 글자를 화면에 그리지 않는다(AI 추천의 ✓확정 동작 버튼과 비밀번호 규칙 아이콘은 그대로)', () => {
  assert.match(read('../src/components/posting/PostingActions.vue'), /isSaved \? '관심 공고 저장됨' : '관심 공고 저장'/)
  for (const path of [
    '../src/components/common/BaseButton.vue',
    '../src/components/posting/PostingActions.vue',
    '../src/components/posting/PostingCard.vue',
  ]) {
    assert.doesNotMatch(read(path), /[✓✔✅☑]/)
  }
})

test('mock 도 지금 보는 회원의 스크랩으로 목록·상세에 scrapped 를 준다', () => {
  const mock = read('../src/api/mock/postings.js')
  assert.match(mock, /const viewer = loggedIn \? \(userId \?\? 'mock-user'\) : null/)
  assert.match(mock, /scrapped: scrappedIds \? scrappedIds\.has\(posting\.id\) : false/)
  assert.match(mock, /view\(posting, \{ withBody: true, scrappedIds \}\)/)
  assert.match(mock, /view\(p, \{ withMatch: sort === 'recommended', scrappedIds \}\)/)
})
