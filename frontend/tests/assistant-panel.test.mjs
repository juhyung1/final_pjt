import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  announcesOwnReply,
  closedReplyNotice,
  isScrolledToEnd,
} from '../src/features/assistant/assistantConfig.ts'
import {
  DEFAULT_PANEL_SIZE,
  MIN_PANEL_SIZE,
  PANEL_EDGE_GAP,
  clampPanelSize,
  dragPanelSize,
  panelKeyMove,
  panelSizeStyle,
  parsePanelSize,
} from '../src/features/assistant/assistantSize.ts'
import { findFreshArrival } from '../src/features/notification/notificationArrival.ts'
import { createSelfAnnounced } from '../src/features/notification/selfAnnounced.ts'

const src = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')
const viewport = { width: 1280, height: 900 }

// ---- 크기 조절 ----

test('왼쪽 위 모서리를 왼쪽·위로 끌면 커지고 오른쪽·아래로 끌면 작아진다', () => {
  assert.deepEqual(dragPanelSize(DEFAULT_PANEL_SIZE, -100, -50, viewport), {
    width: 480,
    height: 610,
  })
  assert.deepEqual(dragPanelSize(DEFAULT_PANEL_SIZE, 40, 60, viewport), { width: 340, height: 500 })
})

test('최소 크기보다 작아지지 않고 화면 밖으로 나가지 않는다', () => {
  assert.deepEqual(dragPanelSize(DEFAULT_PANEL_SIZE, 900, 900, viewport), { ...MIN_PANEL_SIZE })
  assert.deepEqual(dragPanelSize(DEFAULT_PANEL_SIZE, -5000, -5000, viewport), {
    width: viewport.width - PANEL_EDGE_GAP.width,
    height: viewport.height - PANEL_EDGE_GAP.height,
  })
  // 창이 최소 크기보다 작아도 최소 크기 아래로 내려가지 않는다(max-h-dvh 가 화면에 맞춘다)
  assert.deepEqual(clampPanelSize(DEFAULT_PANEL_SIZE, { width: 300, height: 300 }), {
    ...MIN_PANEL_SIZE,
  })
})

test('방향키로도 크기를 바꾸고 다른 키는 건드리지 않는다', () => {
  const press = (key) => {
    const { dx, dy } = panelKeyMove(key)
    return dragPanelSize(DEFAULT_PANEL_SIZE, dx, dy, viewport)
  }
  assert.deepEqual(press('ArrowLeft'), { width: 400, height: 560 })
  assert.deepEqual(press('ArrowRight'), { width: 360, height: 560 })
  assert.deepEqual(press('ArrowUp'), { width: 380, height: 580 })
  assert.deepEqual(press('ArrowDown'), { width: 380, height: 540 })
  for (const key of ['Enter', 'Escape', 'Tab', 'a']) assert.equal(panelKeyMove(key), null)
})

test('저장한 크기만 읽고, 모양이 다르면 버린다', () => {
  assert.deepEqual(parsePanelSize('{"width":500,"height":640}'), { width: 500, height: 640 })
  for (const raw of [null, '', 'null', '[]', '{', '{"width":"500","height":640}', '{"width":500}'])
    assert.equal(parsePanelSize(raw), null, String(raw))
})

test('패널 크기는 창을 줄여도 화면 안에 남게 CSS 변수로 준다', () => {
  assert.deepEqual(panelSizeStyle({ width: 500, height: 640 }), {
    '--assistant-width': 'min(500px, calc(100vw - 64px))',
    '--assistant-height': 'min(640px, calc(100dvh - 48px))',
  })
})

// ---- 말풍선 ----

test('답변은 왼쪽, 내 질문은 오른쪽에 붙고 둘 다 반대쪽을 비운다', () => {
  const bubble = src('features/assistant/components/AssistantBubble.vue')
  assert.match(bubble, /max-w-5\/6/)
  assert.match(bubble, /\? 'self-end /)
  assert.match(bubble, /: 'self-start /)
})

// ---- 닫아 둔 동안의 답변 ----

test('닫아 둔 동안 답변이 끝나거나 실패하면 팝업을 띄우고, 기다리는 중에는 띄우지 않는다', () => {
  assert.equal(closedReplyNotice('succeeded').actionLabel, '답변 보기')
  assert.equal(closedReplyNotice('failed').actionLabel, '확인하기')
  for (const status of ['idle', 'pending', 'running', 'timeout'])
    assert.equal(closedReplyNotice(status), null)
})

test('시간 초과·통신 오류로 확인을 멈춘 작업은 서버 알림이 대신 알린다', () => {
  for (const status of ['pending', 'running', 'succeeded'])
    assert.equal(announcesOwnReply(status, false), true)
  assert.equal(announcesOwnReply('failed', true), true)
  assert.equal(announcesOwnReply('failed', false), false)
  assert.equal(announcesOwnReply('timeout', false), false)
  assert.equal(announcesOwnReply('idle', false), false)
})

test('챗봇이 직접 알리는 작업의 알림만 토스트를 건너뛰고 다른 알림은 그대로 알린다', () => {
  const row = (id, targetId, type = 'AI_JOB_SUCCEEDED') => ({ id, targetId, type, readAt: null })
  const known = new Set([1])
  const chat = row(9, 70)
  const other = row(8, 71)
  assert.equal(findFreshArrival([chat], known, 70), null)
  assert.equal(findFreshArrival([chat, other], known, 70), other)
  assert.equal(findFreshArrival([chat], known), chat)
  // 번호가 같아도 AI 작업 알림이 아니면(글 70번의 댓글) 알린다
  const comment = row(10, 70, 'POST_COMMENT')
  assert.equal(findFreshArrival([comment], known, 70), comment)
})

// 챗봇이 맡은 70번 작업의 새 알림(9번)이 상태 확인보다 먼저 왔다
const chatRow = { id: 9, targetId: 70, type: 'AI_JOB_SUCCEEDED', readAt: null }
function claimed(content = [chatRow], known = [1]) {
  const self = createSelfAnnounced()
  self.claim(70, false)
  self.hold(content, new Set(known))
  return self
}

test('결과를 못 받고 기다리기를 멈추면 건너뛴 알림을 한 번만 돌려준다', () => {
  const self = claimed()
  assert.equal(self.claim(70, false), null) // 대기 → 실행 중으로 바뀌었을 뿐이면 그대로 맡는다
  assert.equal(self.claim(null, false), chatRow)
  assert.equal(self.claim(null, false), null)
  assert.equal(self.jobId(), null)
})

test('사용자가 중단한 작업의 건너뛴 알림은 버린다', () => {
  const self = claimed()
  assert.equal(self.claim(null, true), null)
  assert.equal(self.claim(null, false), null)
})

test('결과를 받은 작업의 알림은 나중에 다시 띄우지 않는다', () => {
  const before = claimed() // 알림이 먼저 오고 결과를 받았다
  before.claim(70, true)
  assert.equal(before.claim(null, false), null)

  const after = createSelfAnnounced() // 결과를 받은 뒤 알림이 왔다
  after.claim(70, true)
  after.hold([chatRow], new Set([1]))
  assert.equal(after.claim(null, false), null)
})

test('이미 알던 알림·읽은 알림·다른 작업의 알림은 맡아 두지 않고, 계정이 바뀌면 버린다', () => {
  assert.equal(claimed([chatRow], [1, 9]).claim(null, false), null)
  assert.equal(claimed([{ ...chatRow, readAt: '2026-12-22' }]).claim(null, false), null)
  assert.equal(claimed([{ ...chatRow, targetId: 71 }]).claim(null, false), null)
  assert.equal(claimed([{ ...chatRow, type: 'POST_COMMENT' }]).claim(null, false), null)
  const self = claimed()
  self.reset()
  assert.equal(self.claim(null, false), null)
})

test('대화를 비우면 그 대화의 미뤄 둔 "봤다"도 버린다', () => {
  const store = src('features/assistant/composables/useAssistant.ts')
  const greeting = store.slice(
    store.indexOf('function greeting'),
    store.indexOf('async function fetchEnabled'),
  )
  assert.match(greeting, /shownJobs = new Set\(\)\s+unseenJob = null/)
})

test('패널을 닫아도 기다리던 답변을 끊지 않고, 알림으로 연 결과를 읽는 중일 때만 끊는다', () => {
  const store = src('features/assistant/composables/useAssistant.ts')
  const close = store.slice(store.indexOf('close: () =>'), store.indexOf('export function'))
  assert.match(close, /if \(openingToken === null\) return[\s\S]*ai\.cancel\(\)/)
})

test('닫혀 있을 때 받은 결과는 "봤다"고 알리지 않고, 패널을 열 때 알린다', () => {
  const store = src('features/assistant/composables/useAssistant.ts')
  const report = store.slice(
    store.indexOf('function reportFinished'),
    store.indexOf('function greeting'),
  )
  assert.match(
    report,
    /if \(isOpen\.value\) \{\s+void announceAiJobSeen\(id, finishedAt\)\s+return/,
  )
  assert.match(report, /function open\(\)[\s\S]*announceAiJobSeen\(unseenJob\.id/)
})

// ---- 스크롤 ----

test('맨 아래를 보고 있는지 판단한다', () => {
  const box = { clientHeight: 400, scrollHeight: 1200 }
  assert.equal(isScrolledToEnd({ ...box, scrollTop: 800 }), true)
  assert.equal(isScrolledToEnd({ ...box, scrollTop: 794.5 }), true)
  assert.equal(isScrolledToEnd({ ...box, scrollTop: 300 }), false)
})

test('패널이 열릴 때도 최신 대화로 내린다', () => {
  assert.match(
    src('features/assistant/composables/useChatScroll.ts'),
    /onMounted\(\(\) => \{\s+toLatest\(\)/,
  )
})
