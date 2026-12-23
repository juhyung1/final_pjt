import assert from 'node:assert/strict'
import test from 'node:test'
import { isChunkError, reopenWithNewVersion } from '../src/utils/staleChunk.ts'

function fakePage({ up = true, now = 100_000, saved = null } = {}) {
  const opened = []
  let value = saved
  return {
    opened,
    page: {
      now: () => now,
      storage: { getItem: () => value, setItem: (_, next) => (value = next) },
      isServerUp: async () => up,
      open: (path) => opened.push(path),
    },
  }
}

test('화면 파일을 못 불러온 오류만 옛 탭 문제로 본다', () => {
  for (const message of [
    'Failed to fetch dynamically imported module: https://x/assets/JobView-a1.js',
    'error loading dynamically imported module: https://x/assets/JobView-a1.js',
    'Importing a module script failed.',
    'Unable to preload CSS for /assets/WelcomeView-b2.css',
  ])
    assert.equal(isChunkError(new TypeError(message)), true, message)
  assert.equal(isChunkError(new Error('Network Error')), false)
  assert.equal(isChunkError('Failed to fetch dynamically imported module'), false)
})

test('가려던 주소를 새 버전으로 다시 연다', async () => {
  const { page, opened } = fakePage()
  assert.equal(await reopenWithNewVersion('/jobs?x=1#a', page), true)
  assert.deepEqual(opened, ['/jobs?x=1#a'])
})

test('다시 연 직후 또 실패하면 되풀이하지 않고, 시간이 지나면 다시 연다', async () => {
  const { page, opened } = fakePage()
  await reopenWithNewVersion('/jobs', page)
  assert.equal(await reopenWithNewVersion('/jobs', page), false)
  assert.equal(opened.length, 1)
  assert.equal(await reopenWithNewVersion('/jobs', { ...page, now: () => 111_000 }), true)
})

test('서버에 닿지 않거나 저장소를 못 쓰면 지금 화면을 둔다', async () => {
  const down = fakePage({ up: false })
  assert.equal(await reopenWithNewVersion('/jobs', down.page), false)
  const blocked = fakePage()
  blocked.page.storage.getItem = () => {
    throw new Error('SecurityError')
  }
  assert.equal(await reopenWithNewVersion('/jobs', blocked.page), false)
  assert.deepEqual([...down.opened, ...blocked.opened], [])
})
