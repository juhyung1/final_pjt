import assert from 'node:assert/strict'
import test from 'node:test'
import { forgetReopen, isChunkError, reopenWithNewVersion } from '../src/utils/staleChunk.ts'

function fakePage({ up = true, current = true } = {}) {
  const opened = []
  const saved = new Map()
  const storage = {
    getItem: (key) => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value),
    removeItem: (key) => saved.delete(key),
  }
  return {
    opened,
    page: {
      storage: () => storage,
      isServerUp: async () => up,
      isCurrent: () => current,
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
  assert.equal(await reopenWithNewVersion('/jobs?x=1#a', page), 'reopened')
  assert.deepEqual(opened, ['/jobs?x=1#a'])
})

test('다시 열어도 실패하면 화면이 열릴 때까지 되풀이하지 않는다', async () => {
  const { page, opened } = fakePage()
  await reopenWithNewVersion('/jobs', page)
  assert.equal(await reopenWithNewVersion('/jobs', page), 'failed')
  assert.equal(await reopenWithNewVersion('/jobs', page), 'failed')
  assert.equal(opened.length, 1)

  forgetReopen(page.storage)
  assert.equal(await reopenWithNewVersion('/jobs', page), 'reopened')
})

test('서버를 확인하는 사이 다른 화면으로 갔으면 다시 열지도 안내하지도 않는다', async () => {
  for (const up of [true, false]) {
    const { page, opened } = fakePage({ up, current: false })
    assert.equal(await reopenWithNewVersion('/jobs', page), 'superseded')
    assert.deepEqual(opened, [])
  }
})

test('서버에 닿지 않거나 저장소를 못 쓰면 지금 화면을 두고 안내한다', async () => {
  const down = fakePage({ up: false })
  assert.equal(await reopenWithNewVersion('/jobs', down.page), 'failed')

  // 저장소가 막힌 브라우저는 window.sessionStorage 를 읽는 순간 던진다
  const blocked = fakePage()
  blocked.page.storage = () => {
    throw new Error('SecurityError')
  }
  assert.equal(await reopenWithNewVersion('/jobs', blocked.page), 'failed')
  assert.doesNotThrow(() => forgetReopen(blocked.page.storage))
  assert.deepEqual([...down.opened, ...blocked.opened], [])
})
