import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

// 12/23 결정: 다른 사람 이름이 나오는 곳은 모두 공개 프로필로 이어진다. 12/21 에는 피드백 글을 누르다 프로필로 넘어간다고 해서
// 링크를 뺐는데, 지금은 이름 글자만 링크이고 글은 누르는 곳이 아니다.
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('팀 피드백 작성자·팀원·공유한 사람의 이름은 공개 프로필 링크다', () => {
  assert.match(read('../src/components/team/FeedbackList.vue'), /<PostAuthor :author="item\.author" \/>/)
  assert.match(read('../src/components/team/ExperienceTeamCard.vue'), /<PostAuthor :author="item\.author" \/>/)
  assert.match(read('../src/components/team/TeamInfoCard.vue'), /name: 'UserProfile'/)
  assert.match(read('../src/components/team/TeamSharedItem.vue'), /name: 'UserProfile'/)
})

test('PostAuthor 는 회원만 링크이고 익명·탈퇴한 사람은 글자만 둔다', () => {
  const author = read('../src/components/community/PostAuthor.vue')
  assert.match(author, /v-if="author\.kind === 'USER'"/)
  assert.match(author, /<span v-else class="truncate text-text-muted">/)
})
