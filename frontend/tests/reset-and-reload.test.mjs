import assert from 'node:assert/strict'
import test from 'node:test'
import { resetAndReload } from '../src/utils/resetAndReload.ts'

test('조건이 바뀌면 목록은 스스로 다시 받으므로 직접 부르지 않는다', async () => {
  let keyword = '백엔드'
  let loads = 0
  await resetAndReload(
    () => keyword,
    async () => {
      keyword = ''
    },
    () => loads++,
  )
  assert.equal(keyword, '')
  assert.equal(loads, 0)
})

test('지울 조건이 없으면 목록을 직접 한 번 새로 받는다', async () => {
  let loads = 0
  await resetAndReload(
    () => ['', 0],
    () => {},
    () => loads++,
  )
  assert.equal(loads, 1)
})
