import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

// 12/22 사용자 결정: 커뮤니티 게시글 목록(게시판·내 활동)은 한 쪽에 10개씩 보이고(13개면 1쪽 10개, 2쪽 3개),
// 쪽 번호는 채용 공고처럼 5개씩 묶어 ‹ › 로 앞뒤 묶음에 간다(BasePager 기본 blockSize 5).
// composable 은 http 클라이언트를 끌어와 시험에서 바로 부를 수 없어 글자로 확인한다.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('게시판과 내 활동 목록은 한 쪽에 10개씩 요청하고 쪽 수를 10으로 나눠 센다', () => {
  const list = read('src/features/community/composables/usePostList.ts')
  assert.match(list, /export const POST_PAGE_SIZE = 10\b/)
  assert.match(list, /size: POST_PAGE_SIZE/)
  assert.match(list, /Math\.ceil\(totalElements\.value \/ POST_PAGE_SIZE\)/)
  const mine = read('src/features/community/composables/useMyPostList.ts')
  assert.match(mine, /export const MY_POST_PAGE_SIZE = 10\b/)
  assert.match(mine, /listMyPosts\(type\.value, page\.value, MY_POST_PAGE_SIZE\)/)
  assert.match(mine, /Math\.ceil\(totalElements\.value \/ MY_POST_PAGE_SIZE\)/)
})

test('두 목록의 쪽 번호 줄은 5개씩 묶는 BasePager 기본값을 그대로 쓴다', () => {
  assert.match(read('src/components/common/BasePager.vue'), /blockSize = 5 \}/)
  for (const view of ['src/views/community/CommunityListView.vue', 'src/views/community/CommunityActivityView.vue']) {
    const src = read(view)
    assert.match(src, /<BasePager\b/)
    assert.doesNotMatch(src, /:block-size=/)
  }
})
