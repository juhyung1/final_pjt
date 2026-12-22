import assert from 'node:assert/strict'
import test from 'node:test'
import { nextTick, ref } from 'vue'
import { useNicknameCheck } from '../src/features/account/composables/useNicknameCheck.ts'

/** 응답을 원하는 순서로 내보내는 가짜 확인 요청. */
function fakeRequest() {
  const calls = []
  const request = (value) =>
    new Promise((resolve, reject) => calls.push({ value, resolve, reject }))
  return { calls, request }
}

test('닉네임 확인: 앞뒤 공백을 떼고 묻고, 값을 고치면 앞 결과를 지운다', async () => {
  const nickname = ref(' 하늘 ')
  const { calls, request } = fakeRequest()
  const { available, check } = useNicknameCheck(() => nickname.value, request)
  const done = check()
  assert.equal(calls[0].value, '하늘')
  calls[0].resolve(true)
  await done
  assert.equal(available.value, true)
  await check() // 같은 값은 다시 묻지 않는다
  assert.equal(calls.length, 1)

  nickname.value = '하늘2'
  await nextTick()
  assert.equal(available.value, null)
  nickname.value = '하늘'
  await nextTick()
  assert.equal(available.value, null)
})

test('닉네임 확인: 늦게 온 예전 응답이 새 값의 결과를 덮지 않는다', async () => {
  const nickname = ref('먼저')
  const { calls, request } = fakeRequest()
  const { available, check } = useNicknameCheck(() => nickname.value, request)
  const first = check()
  nickname.value = '나중'
  await nextTick()
  const second = check()
  calls[1].resolve(false)
  await second
  calls[0].resolve(true)
  await first
  assert.equal(available.value, false)
})

test('닉네임 확인: 빈 값은 묻지 않고, 실패하면 아무것도 보이지 않는다', async () => {
  const nickname = ref('   ')
  const { calls, request } = fakeRequest()
  const { available, check } = useNicknameCheck(() => nickname.value, request)
  await check()
  assert.equal(calls.length, 0)
  nickname.value = '하늘'
  await nextTick()
  const done = check()
  calls[0].reject(new Error('429'))
  await done
  assert.equal(available.value, null)
})
