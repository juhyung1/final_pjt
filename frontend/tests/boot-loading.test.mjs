import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'
import {
  BOOT_MAX_MS,
  BOOT_MIN_MS,
  BOOT_QUIET_MS,
  bootMinMs,
  canReveal,
} from '../src/utils/bootLoading.ts'
import {
  pendingRequestCount,
  requestSettled,
  requestStarted,
} from '../src/utils/pendingRequests.ts'

const ready = { elapsed: BOOT_MIN_MS, isMounted: true, quietFor: BOOT_QUIET_MS, minMs: BOOT_MIN_MS }

test('데이터가 빨리 와도 애니메이션 한 바퀴(2초)는 보여 준다', () => {
  assert.equal(BOOT_MIN_MS, 2000)
  assert.equal(canReveal({ ...ready, elapsed: 1999 }), false)
  assert.equal(canReveal(ready), true)
})

test('애니메이션 한 바퀴 길이는 index.html 과 같다', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  assert.match(html, new RegExp(`--boot-cycle: ${BOOT_MIN_MS / 1000}s`))
})

test('첫 데이터를 기다리는 동안에는 걷지 않아 스켈레톤이 이어서 보이지 않는다', () => {
  assert.equal(canReveal({ ...ready, elapsed: 5000, quietFor: 0 }), false)
})

test('응답이 너무 느리면 상한에서 걷고 스켈레톤에 넘긴다', () => {
  assert.equal(canReveal({ ...ready, elapsed: BOOT_MAX_MS, quietFor: 0 }), true)
})

test('앱이 붙기 전에는 상한이 지나도 걷지 않는다(빈 화면 방지)', () => {
  assert.equal(canReveal({ ...ready, elapsed: BOOT_MAX_MS, isMounted: false }), false)
})

test('움직임 줄이기 설정이면 최소 시간을 두지 않고, 잘못된 설정값은 기본값을 쓴다', () => {
  assert.equal(bootMinMs(undefined, true), 0)
  assert.equal(bootMinMs(undefined, false), BOOT_MIN_MS)
  assert.equal(bootMinMs('', false), BOOT_MIN_MS)
  assert.equal(bootMinMs('abc', false), BOOT_MIN_MS)
  assert.equal(bootMinMs('0', false), 0)
})

test('기다리는 요청 수는 0 아래로 내려가지 않는다', () => {
  requestStarted()
  requestStarted()
  requestSettled()
  assert.equal(pendingRequestCount(), 1)
  requestSettled()
  requestSettled()
  assert.equal(pendingRequestCount(), 0)
})

test('내용을 불러오는 자리는 스켈레톤을 쓴다. 회전 표시는 버튼·처리 중 안내에만 남긴다', () => {
  const root = new URL('../src/', import.meta.url)
  const allowed = [
    'BaseButton.vue',
    'BaseSpinner.vue',
    'AiStatus.vue', // AI 처리 중
    'AppAccountMenu.vue', // 로그아웃 중
    'ChallengeImageField.vue', // 이미지 만드는 중
    'CompetencyTagEditor.vue', // 입력칸 옆 한 줄 안내
    'PostDetailView.vue', // 글 상세 흰 박스 작업이 끝난 뒤 바꾼다
  ]
  const files = readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.vue'))
  const left = files.filter(
    (f) =>
      !allowed.some((name) => f.endsWith(name)) &&
      readFileSync(new URL(f.replaceAll('\\', '/'), root), 'utf8').includes('<BaseSpinner'),
  )
  assert.deepEqual(left, [])
})
