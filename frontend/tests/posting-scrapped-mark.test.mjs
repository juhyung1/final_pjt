import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'

// 12/22 QA: 관심 공고 저장은 하트다. 저장 이유·메모·수정은 화면에서 뺐다(서버 칸은 남아 있다).
// 누르는 동작은 e2e/scrap-heart.spec.ts 가 화면에서 확인하고, 여기서는 응답 모양과 빠진 것만 글자로 본다.
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('등록·실시간 공고 응답의 scrapId 는 서버가 숫자를 줄 때만 숫자고 없으면 null 이다', () => {
  const api = read('../src/api/postings.ts')
  assert.equal(
    api.match(/scrapId: typeof item\.scrapId === 'number' \? item\.scrapId : null,/g)?.length,
    2,
  )
})

test('목록 카드와 상세가 모두 하트 하나를 쓴다', () => {
  for (const name of ['PostingCard', 'LivePostingItem', 'PostingActions', 'LivePostingHeader']) {
    const file = read(`../src/components/posting/${name}.vue`)
    assert.equal(file.match(/<ScrapHeartButton/g)?.length, 1, name)
    assert.doesNotMatch(file, /관심 공고 저장됨|관심 공고 ✓/, name)
  }
})

test('저장 이유·메모를 받거나 보여 주는 화면이 없다', () => {
  for (const name of ['ScrapModal', 'ScrapEditModal', 'ScrapReasonInput']) {
    assert.equal(
      existsSync(new URL(`../src/components/posting/${name}.vue`, import.meta.url)),
      false,
    )
  }
  assert.doesNotMatch(
    read('../src/features/posting/components/ScrapListRow.vue'),
    /item\.(reason|note)|수정</,
  )
})

test('목록의 삭제 확인창은 자동 마감 일정이 함께 지워지고 직접 만든 것은 남는다고 안내한다', () => {
  assert.match(
    read('../src/views/job/ScrapListView.vue'),
    /자동으로 넣은 마감 일정도 지워져요\. 지원 상태·메모와 직접 만들거나 고친 일정은 남아요\./,
  )
})

test('지원 상태 PLANNED 의 이름은 "지원 예정"이다', () => {
  assert.match(read('../src/api/applicationRules.ts'), /value: 'PLANNED', label: '지원 예정'/)
})

test('mock 도 지금 보는 회원의 스크랩으로 목록·상세에 scrapped·scrapId 를 준다', () => {
  const mock = read('../src/api/mock/postings.js')
  assert.match(mock, /const viewer = loggedIn \? \(userId \?\? 'mock-user'\) : null/)
  assert.match(mock, /scrapped: scrappedIds \? scrappedIds\.has\(posting\.id\) : false/)
  assert.match(mock, /scrapId: scrappedIds\?\.get\(posting\.id\) \?\? null/)
})
