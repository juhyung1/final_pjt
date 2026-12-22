import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  isQuotaExhausted,
  isQuotaPastReset,
  MAX_QUOTA_WAIT_MS,
  QUOTA_RETRY_MS,
  quotaMessage,
  quotaWaitMs,
  readAiQuota,
  toAiQuota,
} from '../src/utils/aiQuota.ts'
import { mockAiQuota } from '../src/api/mock/jobCompare.js'

const quota = (remaining, limit = 20) => ({
  limit,
  used: limit - remaining,
  remaining,
  resetsAt: '2026-12-13T00:00:00+09:00',
  unlimited: false,
})

test('quotaMessage: 남아 있으면 남은 횟수와 한도를 보인다', () => {
  assert.equal(quotaMessage(quota(12)), '오늘 남은 AI 횟수 12/20회')
  assert.equal(quotaMessage(quota(1)), '오늘 남은 AI 횟수 1/20회')
})

test('quotaMessage: 0이면 다 썼다고 알리고 내일 0시에 채워진다고 한다', () => {
  assert.equal(quotaMessage(quota(0)), '오늘 AI 횟수를 다 썼어요. 내일 0시에 다시 채워져요.')
  assert.equal(isQuotaExhausted(quota(0)), true)
  assert.equal(isQuotaExhausted(quota(1)), false)
})

test('운영자(unlimited)는 남은 횟수가 0이어도 다 쓴 것이 아니고 제한이 없다고 알린다', () => {
  const admin = { ...quota(0), unlimited: true }
  assert.equal(isQuotaExhausted(admin), false)
  assert.equal(quotaMessage(admin), '운영자는 AI 횟수 제한이 없어요.')
  assert.deepEqual(toAiQuota(admin), admin)
})

test('toAiQuota: unlimited 가 없거나 true 가 아니면 한도가 있는 것으로 본다', () => {
  const { unlimited: _, ...old } = quota(5)
  assert.equal(toAiQuota(old).unlimited, false)
  assert.equal(toAiQuota({ ...old, unlimited: 'true' }).unlimited, false)
})

test('toAiQuota: 올바른 응답만 받아들인다', () => {
  assert.deepEqual(toAiQuota(quota(5)), quota(5))
  assert.equal(toAiQuota(null), null)
  assert.equal(toAiQuota('x'), null)
  assert.equal(toAiQuota({ limit: 20, used: 0 }), null)
  assert.equal(toAiQuota({ limit: 20, used: 0, remaining: -1, resetsAt: '' }), null)
  assert.equal(toAiQuota({ limit: '20', used: 0, remaining: 20, resetsAt: '' }), null)
})

test('readAiQuota: 읽기에 실패해도 던지지 않고 null 을 준다', async () => {
  assert.deepEqual(await readAiQuota(async () => quota(3)), quota(3))
  assert.equal(
    await readAiQuota(async () => {
      throw new Error('401')
    }),
    null,
  )
  assert.equal(await readAiQuota(async () => ({ nope: true })), null)
})

test('mockAiQuota: 쓴 만큼 줄고 0 아래로 내려가지 않는다', () => {
  assert.equal(mockAiQuota(0).remaining, 20)
  assert.equal(mockAiQuota(7).remaining, 13)
  assert.equal(mockAiQuota(25).remaining, 0)
  assert.equal(mockAiQuota(25).used, 25)
  assert.equal(mockAiQuota(25).unlimited, false)
  assert.equal(mockAiQuota(25, { unlimited: true }).unlimited, true)
})

test('useAiJob: 접수·실패(폴링 결과 포함)·다시 시도 뒤에 남은 횟수를 다시 읽는다', () => {
  const src = readFileSync(new URL('../src/composables/useAiJob.ts', import.meta.url), 'utf8')
  const body = (name) => {
    const i = src.indexOf(`function ${name}(`)
    assert.ok(i >= 0, name)
    return src.slice(i, src.indexOf('\n  }\n', i))
  }
  assert.match(body('submit'), /refreshAiQuota\(\)/)
  assert.match(body('fail'), /refreshAiQuota\(\)/)
  // 폴링으로 받은 서버 실패는 fail() 을 거치지 않는다(D-24 뒤 failWith 만 부른다)
  const failed = body('applyJob').split("job.status === 'FAILED'")[1]
  assert.match(failed.split('} else')[0], /refreshAiQuota\(\)/)
  assert.match(body('retry'), /\/retry`[\s\S]*?refreshAiQuota\(\)[\s\S]*?poll\(token\)/)
})

test('useAiQuota: 읽는 중에 다시 요청하면 끝난 뒤 한 번 더 읽고, 다른 사용자의 숫자는 보이지 않는다', () => {
  const src = readFileSync(new URL('../src/composables/useAiQuota.ts', import.meta.url), 'utf8')
  // 진행 중인 읽기를 그대로 돌려주기만 하면 접수 직후의 갱신이 접수 전 숫자로 끝난다
  assert.match(src, /if \(inFlight\) \{\s*readAgain = true/)
  assert.match(src, /while \(readAgain\)/)
  // 사용자 전환: 숫자마다 누구의 것인지 두고 지금 사용자의 것만 보인다. 바뀌기 전에 시작한 읽기 결과는 쓰지 않는다
  assert.match(src, /watch\(\s*\(\) => auth\.user\?\.id/)
  assert.match(src, /quotaUserId\.value === id \? quota\.value : null/)
  assert.match(
    src,
    /reader === currentUserId\(\)\) \{\s*quota\.value = next\s*quotaUserId\.value = reader/,
  )
})

const RESET = Date.parse('2026-12-13T00:00:00+09:00')

test('isQuotaPastReset: resetsAt 에 닿거나 지나야 true, 읽을 수 없는 시각은 false', () => {
  assert.equal(isQuotaPastReset(quota(5), RESET - 1), false)
  assert.equal(isQuotaPastReset(quota(5), RESET), true)
  assert.equal(isQuotaPastReset(quota(5), RESET + 3600_000), true)
  assert.equal(isQuotaPastReset({ ...quota(5), resetsAt: '' }, RESET + 1), false)
  assert.equal(isQuotaPastReset({ ...quota(5), resetsAt: '자정' }, RESET + 1), false)
})

test('quotaWaitMs: 자정까지 기다리되 setTimeout 상한을 넘지 않고, 지났으면 짧게 다시 읽는다', () => {
  // 자정 10분 전이면 정확히 10분
  assert.equal(quotaWaitMs(quota(5), RESET - 600_000), 600_000)
  // 하루가 남았으면 한 번에 MAX_QUOTA_WAIT_MS 만 기다리고 깨어나 다시 계산한다
  assert.equal(quotaWaitMs(quota(5), RESET - 24 * 3600_000), MAX_QUOTA_WAIT_MS)
  assert.ok(MAX_QUOTA_WAIT_MS < 2 ** 31 - 1)
  // 이미 지났는데 옛 숫자면 재시도 간격
  assert.equal(quotaWaitMs(quota(5), RESET), QUOTA_RETRY_MS)
  assert.equal(quotaWaitMs(quota(5), RESET + 5 * 3600_000), QUOTA_RETRY_MS)
  // 시각을 읽을 수 없으면 타이머를 걸지 않는다
  assert.equal(quotaWaitMs({ ...quota(5), resetsAt: '' }, RESET - 1000), null)
})

test('useAiQuota: 자정에 다시 읽는 타이머는 값이 바뀔 때마다 새로 걸고, 화면이 없거나 계정이 바뀌면 지운다', () => {
  const src = readFileSync(new URL('../src/composables/useAiQuota.ts', import.meta.url), 'utf8')
  const body = (name) => {
    const i = src.indexOf(`function ${name}(`)
    assert.ok(i >= 0, name)
    return src.slice(i, src.indexOf('\n}\n', i))
  }
  // 새로 걸기 전에 이전 타이머를 지운다. 화면이 없으면 걸지 않는다
  assert.match(
    body('scheduleReset'),
    /^[\s\S]*clearResetTimer\(\)[\s\S]*subscribers === 0[\s\S]*setTimeout/,
  )
  // 새 숫자를 받을 때마다 다시 건다
  assert.match(src, /quotaUserId\.value = reader\s*scheduleReset\(\)/)
  // 마지막 화면이 사라지면 타이머와 리스너를 정리한다
  assert.match(
    body('unsubscribe'),
    /clearResetTimer\(\)[\s\S]*removeEventListener\('visibilitychange'[\s\S]*removeEventListener\('focus'/,
  )
  assert.match(src, /onBeforeUnmount\(unsubscribe\)/)
  // 계정이 바뀌면 이전 사용자의 타이머를 끊는다
  assert.match(src, /if \(id !== before\) clearResetTimer\(\)/)
  // 탭이 다시 보이거나 포커스를 받을 때 자정이 지났으면 읽는다
  assert.match(
    body('subscribe'),
    /addEventListener\('visibilitychange', refreshIfPastReset\)[\s\S]*addEventListener\('focus', refreshIfPastReset\)/,
  )
  assert.match(
    body('refreshIfPastReset'),
    /isQuotaPastReset\(quota\.value, Date\.now\(\)\)[\s\S]*refreshAiQuota\(\)/,
  )
})

test('PostingAiHelper: 남은 횟수 안내는 첫 요청 블록(v-if="!helper") 밖에 있어 결과·다시 만들기와 함께 보인다', () => {
  const src = readFileSync(
    new URL('../src/components/posting/PostingAiHelper.vue', import.meta.url),
    'utf8',
  )
  const noticeAt = src.indexOf('<AiQuotaNotice')
  assert.ok(noticeAt >= 0)
  // v-if="!helper" 인 <div> 가 닫히기 전에 안내가 나오면 안 된다
  const open = src.indexOf('<div v-if="!helper">')
  assert.ok(open >= 0)
  const close = src.indexOf('</div>', open)
  assert.ok(noticeAt > close, '안내가 v-if="!helper" 블록 안에 있다')
  // 안내 줄 자체에는 helper 조건이 붙지 않는다
  assert.doesNotMatch(src.slice(noticeAt, src.indexOf('/>', noticeAt)), /v-if/)
  // 그리고 결과의 다시 만들기(request(true))는 그대로 있다
  assert.match(src, /@retry="request\(true\)"/)
})
