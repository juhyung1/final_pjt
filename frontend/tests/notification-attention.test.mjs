import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  createArrivalAttention,
  MIN_PULSE_GAP_MS,
  REMIND_INTERVAL_MS,
  REMIND_MAX,
} from '../src/features/notification/arrivalAttention.ts'
import { arrivalToast } from '../src/features/notification/notificationArrival.ts'

/** 가짜 시계와 화면 숨김을 주입한 상태. tick 은 예정 시각 순서대로 타이머를 돌린다. */
function setup() {
  let time = 0
  let hidden = false
  let seq = 0
  const timers = new Map()
  let state = { hasUnseen: false, pulse: 0, arrivalPulse: 0, quietPulse: 0 }
  const attention = createArrivalAttention({
    onChange: (next) => (state = next),
    isHidden: () => hidden,
    now: () => time,
    setTimer: (fn, ms) => {
      timers.set((seq += 1), { at: time + ms, fn })
      return seq
    },
    clearTimer: (id) => timers.delete(id),
  })
  return {
    attention,
    state: () => state,
    pending: () => timers.size,
    tick(ms) {
      const until = time + ms
      for (;;) {
        const next = [...timers].sort((a, b) => a[1].at - b[1].at)[0]
        if (!next || next[1].at > until) break
        timers.delete(next[0])
        time = next[1].at
        next[1].fn()
      }
      time = until
    },
    hide(value) {
      hidden = value
      attention.visibilityChanged()
    },
  }
}

test('도착하면 한 번 움직이고 확인할 때까지 간격마다 다시 움직인다', () => {
  const t = setup()
  t.attention.arrive(1)
  assert.deepEqual(t.state(), { hasUnseen: true, pulse: 1, arrivalPulse: 1, quietPulse: 0 })
  t.tick(REMIND_INTERVAL_MS - 1)
  assert.equal(t.state().pulse, 1)
  t.tick(1)
  assert.equal(t.state().pulse, 2)
  assert.equal(t.state().arrivalPulse, 1) // 토스트는 되풀이하지 않는다
})

test('정해 둔 횟수만 되풀이하고, 표시는 확인할 때까지 남는다', () => {
  const t = setup()
  t.attention.arrive(1)
  t.tick(REMIND_INTERVAL_MS * (REMIND_MAX + 5))
  assert.equal(t.state().pulse, 1 + REMIND_MAX)
  assert.equal(t.state().hasUnseen, true)
  assert.equal(t.pending(), 0)
  // 탭을 다시 봐도 더 움직이지 않는다.
  t.hide(true)
  t.hide(false)
  assert.equal(t.state().pulse, 1 + REMIND_MAX)
})

test('알림 창을 열면(acknowledge) 바로 멈춘다', () => {
  const t = setup()
  t.attention.arrive(1)
  t.attention.arrive(2)
  t.attention.acknowledge()
  assert.equal(t.state().hasUnseen, false)
  assert.equal(t.state().quietPulse, t.state().pulse) // 돌던 움직임도 멈춘다
  assert.equal(t.pending(), 0)
})

test('알림 창을 보는 중에 온 알림은 한 번은 움직이고 되풀이하지 않는다', () => {
  const t = setup()
  t.attention.arrive(1)
  t.attention.seenOnArrival()
  assert.equal(t.state().hasUnseen, false)
  assert.ok(t.state().pulse > t.state().quietPulse)
  assert.equal(t.pending(), 0)
})

test('도착한 알림을 모두 읽어야 멈추고, 상관없는 알림을 읽는 것은 영향이 없다', () => {
  const t = setup()
  t.attention.arrive(1)
  t.attention.arrive(2)
  t.attention.read(99)
  t.attention.read(1)
  assert.equal(t.state().hasUnseen, true)
  assert.equal(t.pending(), 1)
  t.attention.read(2)
  assert.equal(t.state().hasUnseen, false)
  assert.equal(t.pending(), 0)
})

test('도착이 없으면(접속할 때 쌓여 있던 알림) 움직이지 않는다', () => {
  const t = setup()
  t.attention.read(1)
  t.hide(true)
  t.hide(false)
  t.tick(REMIND_INTERVAL_MS * 3)
  assert.deepEqual(t.state(), { hasUnseen: false, pulse: 0, arrivalPulse: 0, quietPulse: 0 })
})

test('숨겨진 탭에서는 쉬고, 다시 보면 바로 한 번 움직이고 이어진다', () => {
  const t = setup()
  t.hide(true)
  t.attention.arrive(1)
  assert.equal(t.pending(), 0)
  t.tick(REMIND_INTERVAL_MS * 10)
  assert.equal(t.state().pulse, 1)
  t.hide(false)
  assert.equal(t.state().pulse, 2)
  t.tick(REMIND_INTERVAL_MS)
  assert.equal(t.state().pulse, 3)
})

test('알림이 몰려와도 움직임은 최소 간격보다 자주 새로 시작하지 않는다', () => {
  const t = setup()
  for (let i = 1; i <= 10; i += 1) {
    t.attention.arrive(i)
    t.tick(50)
  }
  assert.equal(t.state().pulse, 1)
  t.tick(MIN_PULSE_GAP_MS)
  t.attention.arrive(11)
  assert.equal(t.state().pulse, 2)
})

test('새 알림이 오면 되풀이 횟수를 처음부터 센다', () => {
  const t = setup()
  t.attention.arrive(1)
  t.tick(REMIND_INTERVAL_MS * (REMIND_MAX + 1))
  t.attention.arrive(2)
  const before = t.state().pulse
  t.tick(REMIND_INTERVAL_MS)
  assert.equal(t.state().pulse, before + 1)
})

test('로그아웃·계정 전환(reset) 뒤에는 남지 않고, 움직임 번호는 되돌리지 않는다', () => {
  const t = setup()
  t.attention.arrive(1)
  t.attention.reset()
  assert.equal(t.state().hasUnseen, false)
  assert.equal(t.state().pulse, 1)
  assert.equal(t.pending(), 0)
})

test('갈 곳이 없는 알림의 토스트도 누를 수 있게 알림 목록으로 보낸다', () => {
  let dismissed = 0
  const toast = arrivalToast(
    { id: 1, type: 'POST_COMMENT', targetType: 'UNKNOWN', targetId: 1, message: '새 소식' },
    undefined,
    () => (dismissed += 1),
  )
  assert.equal(toast.to, '/notifications')
  assert.equal(toast.icon, 'bell')
  assert.equal(toast.label, '새 알림 · 댓글')
  toast.onDismiss()
  assert.equal(dismissed, 1)
})

// 퍼지는 원은 1초에 3번을 넘겨 번쩍이면 안 된다(WCAG 2.3.1): 한 번의 길이가 1/3초보다 길고 끝없이 돌지 않는다.
test('새 알림의 퍼지는 원은 1초에 3번보다 느리고 끝이 있다', () => {
  const css = readFileSync(new URL('../src/styles/main.css', import.meta.url), 'utf8')
  for (const name of ['bell-halo', 'badge-bounce', 'badge-pulse', 'toast-glow']) {
    const rule = css.match(new RegExp(`animation: ${name} (\\d+)ms [^;]*;`))
    assert.ok(rule, name)
    assert.ok(Number(rule[1]) > 334, name)
    assert.doesNotMatch(rule[0], /infinite/)
  }
})
