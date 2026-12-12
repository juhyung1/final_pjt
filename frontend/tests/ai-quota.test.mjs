import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { isQuotaExhausted, quotaMessage, readAiQuota, toAiQuota } from '../src/utils/aiQuota.ts'
import { mockAiQuota } from '../src/api/mock/jobCompare.js'

const quota = (remaining, limit = 20) => ({
  limit,
  used: limit - remaining,
  remaining,
  resetsAt: '2026-12-13T00:00:00+09:00',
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
