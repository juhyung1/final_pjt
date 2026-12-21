import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

// 12/21 QA 12번: 팀 "공유된 기록"의 피드백을 누르면 작성자 공개 프로필로 넘어갔다. 피드백 안에는 누르는 곳을 두지 않는다.
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('피드백 목록은 작성자 닉네임을 링크 없이 보여 준다', () => {
  const list = read('../src/components/team/FeedbackList.vue')
  assert.match(list, /<PostAuthor :author="item\.author" :linked="false" \/>/)
  assert.doesNotMatch(list, /RouterLink|<a\s/)
})

test('PostAuthor 는 linked=false 면 회원도 글자만 두고, 기본(글·댓글)은 지금처럼 프로필 링크다', () => {
  const author = read('../src/components/community/PostAuthor.vue')
  assert.match(author, /const \{ tone = 'plain', linked = true \} = defineProps<Props>\(\)/)
  assert.match(author, /v-if="author\.kind === 'USER' && linked"/)
  assert.match(author, /<span v-else-if="author\.kind === 'USER'" class="truncate text-ink">/)
})
