import assert from 'node:assert/strict'
import test from 'node:test'
import { isTransientApiError, shouldShowApiErrorToast } from '../src/utils/apiErrorNotice.ts'

test('isTransientApiError: 5xx 와 응답 없는 네트워크 오류만 일시적 오류', () => {
  assert.equal(isTransientApiError(500), true)
  assert.equal(isTransientApiError(503), true)
  assert.equal(isTransientApiError(undefined), true)
  assert.equal(isTransientApiError(0), true)
  assert.equal(isTransientApiError(400), false)
  assert.equal(isTransientApiError(401), false)
  assert.equal(isTransientApiError(404), false)
})

test('isTransientApiError: 취소된 요청은 오류로 보지 않는다', () => {
  assert.equal(isTransientApiError(undefined, true), false)
})

test('shouldShowApiErrorToast: 같은 토스트는 창 안에서 한 번만', () => {
  assert.equal(shouldShowApiErrorToast(1000, null), true)
  assert.equal(shouldShowApiErrorToast(5000, 1000, 8000), false)
  assert.equal(shouldShowApiErrorToast(9000, 1000, 8000), true)
})
