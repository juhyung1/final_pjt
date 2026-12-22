import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

// 12/21 QA 2차 1번: 화면 제목 위 파란 작은 글씨(eyebrow)를 없애고 탭마다 위 공백을 본문(AppLayout main pt-9) 하나로 맞춘다.
const root = fileURLToPath(new URL('..', import.meta.url))
const read = (path) => readFileSync(join(root, path), 'utf8')

function vueFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) return vueFiles(full)
    return full.endsWith('.vue') ? [full] : []
  })
}

test('BasePageHeader 에 eyebrow 를 넘기는 화면은 가입 단계 표시(SignupView)뿐이다', () => {
  const users = vueFiles(join(root, 'src'))
    .filter((file) => /:?eyebrow=/.test(readFileSync(file, 'utf8')))
    .map((file) => relative(root, file).replaceAll('\\', '/'))
  assert.deepEqual(users, ['src/views/auth/SignupView.vue'])
})

test('제목 위 파란 줄을 따로 그리던 화면에서 그 줄이 없다', () => {
  assert.doesNotMatch(read('src/features/home/components/HomeGreeting.vue'), /홈 · |dateLabel/)
  assert.doesNotMatch(read('src/views/record/ExperienceDetailView.vue'), /경험 기록 · 상세/)
  assert.doesNotMatch(read('src/views/record/ProgressView.vue'), /<p[^>]*>\s*직무 분석 \/ 진행 기록/)
  assert.doesNotMatch(read('src/features/challenge/components/ChallengeHero.vue'), /챌린지 · \{\{/)
  assert.doesNotMatch(read('src/views/record/ExperimentListView.vue'), /실험실 \/ 내 실험|text-primary-800/)
})

test('홈 날짜 글자를 만드는 함수와 prop 이 남지 않았다', () => {
  assert.doesNotMatch(read('src/utils/homeDates.ts'), /homeDateLabel/)
  assert.doesNotMatch(read('src/features/home/composables/useHomeExtras.ts'), /dateLabel/)
  assert.doesNotMatch(read('src/views/record/HomeView.vue'), /date-label/)
})

test('내 실험 목록은 다른 탭과 같은 제목 블록이고 위에 따로 여백을 더하지 않는다', () => {
  const src = read('src/views/record/LabView.vue')
  assert.match(src, /<BasePageHeader[^>]*:title="current\.label"/)
  assert.match(read('src/features/challenge/labTabs.ts'), /label: '내 실험'/)
  assert.doesNotMatch(src + read('src/views/record/ExperimentListView.vue'), /<div class="[^"]*\bpt-\d/)
  assert.match(src, /data-tour="experiment-actions"/)
})

test('커뮤니티 글 머리는 게시판·직무 글씨를 없애되 고정 칩과 이전 링크는 남긴다', () => {
  const header = read('src/features/community/components/PostDetailHeader.vue')
  assert.doesNotMatch(header, /boardLabel|NO_ROLE_LABEL/)
  assert.match(header, /<BaseChip v-if="post\.pinned"[^>]*>고정<\/BaseChip>/)
  assert.match(read('src/views/community/PostDetailView.vue'), /<BaseBackLink[^>]*>\s*커뮤니티\s*<\/BaseBackLink>/)
})

test('일반 화면의 위 공백은 AppLayout main 의 pt-9 하나다', () => {
  assert.match(read('src/components/layout/AppLayout.vue'), /<main v-else id="main"[^>]*class="container pt-9 /)
})
