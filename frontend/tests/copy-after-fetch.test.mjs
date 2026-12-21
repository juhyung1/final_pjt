import assert from 'node:assert/strict'
import test from 'node:test'
import { copyAfterFetch } from '../src/utils/copyText.ts'

function stub({ clipboard, item }) {
  const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  Object.defineProperty(globalThis, 'navigator', { value: { clipboard }, configurable: true, writable: true })
  globalThis.ClipboardItem = item
  return () => {
    if (nav) Object.defineProperty(globalThis, 'navigator', nav)
    else delete globalThis.navigator
    delete globalThis.ClipboardItem
  }
}

class FakeItem {
  constructor(data) {
    this.data = data
  }
}

test('ClipboardItem 을 쓰면 글자를 받기 전에 write 가 동기로 시작된다', async () => {
  let resolveText
  const getText = new Promise((r) => (resolveText = r))
  let started = false
  let item
  const restore = stub({
    clipboard: {
      write: async (items) => {
        started = true
        item = items[0]
        await item.data['text/plain']
      },
    },
    item: FakeItem,
  })
  try {
    const result = copyAfterFetch(getText)
    assert.equal(started, true, '글자를 받기 전에 write 호출')
    resolveText('https://x/shared/abc')
    assert.deepEqual(await result, { copied: true, text: 'https://x/shared/abc' })
    assert.equal(await (await item.data['text/plain']).text(), 'https://x/shared/abc')
  } finally {
    restore()
  }
})

test('write 가 거부되면 writeText 로 다시 시도한다', async () => {
  const written = []
  const restore = stub({
    clipboard: {
      write: async () => {
        throw new Error('NotAllowed')
      },
      writeText: async (t) => written.push(t),
    },
    item: FakeItem,
  })
  try {
    assert.deepEqual(await copyAfterFetch(Promise.resolve('u')), { copied: true, text: 'u' })
    assert.deepEqual(written, ['u'])
  } finally {
    restore()
  }
})

test('ClipboardItem 이 없으면 writeText 를 쓴다', async () => {
  const written = []
  const restore = stub({ clipboard: { writeText: async (t) => written.push(t) }, item: undefined })
  try {
    assert.deepEqual(await copyAfterFetch(Promise.resolve('u2')), { copied: true, text: 'u2' })
    assert.deepEqual(written, ['u2'])
  } finally {
    restore()
  }
})

test('모두 실패하면 copied=false 와 글자를 돌려줘 두 번째 눌림에 쓴다', async () => {
  const restore = stub({
    clipboard: {
      write: async () => {
        throw new Error('x')
      },
      writeText: async () => {
        throw new Error('y')
      },
    },
    item: FakeItem,
  })
  try {
    assert.deepEqual(await copyAfterFetch(Promise.resolve('u3')), { copied: false, text: 'u3' })
  } finally {
    restore()
  }
})

test('글자를 받는 약속이 실패하면 그 오류를 던진다', async () => {
  const restore = stub({
    clipboard: {
      write: async (items) => {
        await items[0].data['text/plain']
      },
    },
    item: FakeItem,
  })
  try {
    await assert.rejects(copyAfterFetch(Promise.reject(new Error('SHARE_NOT_OPEN'))), /SHARE_NOT_OPEN/)
  } finally {
    restore()
  }
})
