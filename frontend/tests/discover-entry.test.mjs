import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { GITHUB_HINT_LINK_LABEL, GITHUB_HINT_TEXT } from '../src/features/experience/githubHint.ts'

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
  assert.match(read('src/views/job/PostingDetailView.vue'), /v-if="!auth\.isLoggedIn"[^>]*>\s*로그인하면 자소서를 쓰고/)
})

test('경험 작성: GitHub 안내 문구와 /github 링크, 연결되면 숨김', () => {
  assert.equal(GITHUB_HINT_TEXT, 'GitHub 계정을 연결하면 경험에 붙인 링크를 한곳에서 확인할 수 있어요.')
  assert.equal(GITHUB_HINT_LINK_LABEL, 'GitHub 연결하기')
  const comp = read('src/features/experience/components/GithubConnectHint.vue')
  assert.match(comp, /v-if="!connected"/)
  assert.match(comp, /:to="\{ name: 'GithubConnect' \}"/)
  assert.match(read('src/router/githubRoutes.ts'), /path: '\/github',\s*name: 'GithubConnect'/)
  assert.match(read('src/views/record/ExperienceFormView.vue'), /<GithubConnectHint \/>/)
})
