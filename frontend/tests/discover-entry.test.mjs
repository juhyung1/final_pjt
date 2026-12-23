import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('공고 상세: 자소서 쓰기는 맨 앞 채운 버튼이고 기존 CoverLetter 라우트로 간다', () => {
  const src = read('src/components/posting/PostingActions.vue')
  const first = src.indexOf('<BaseButton')
  assert.match(
    src.slice(first, first + 160),
    /variant="primary" :to="\{ name: 'CoverLetter', params: \{ id: posting\.id \} \}"/,
  )
  assert.equal(src.match(/자소서 쓰기\r?\n/g).length, 1)
})

test('공고 상세: 비회원에게 로그인 안내 문구가 나온다', () => {
  assert.match(
    read('src/views/job/PostingDetailView.vue'),
    /v-if="!auth\.isLoggedIn"[^>]*>\s*로그인하면 자소서를 쓰고/,
  )
})

test('경험 작성: GitHub 연결 안내 대신 전에 붙인 링크를 고른다', () => {
  assert.match(read('src/router/githubRoutes.ts'), /path: '\/github',\s*name: 'GithubConnect'/)
  assert.match(
    read('src/features/experience/components/ExperienceFormFields.vue'),
    /<GithubLinkPicker v-if="isPickerOpen"/,
  )
})
