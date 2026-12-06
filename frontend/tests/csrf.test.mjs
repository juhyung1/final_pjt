import assert from 'node:assert/strict'
import test from 'node:test'
import axios from 'axios'
import { createServer } from 'vite'

test('CSRF 발급 실패 시 변경 요청을 보내지 않고 다음 요청에서 재시도한다', async () => {
  const vite = await createServer({
    configFile: false,
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true },
    appType: 'custom',
  })
  const originalGet = axios.get
  const originalDocument = globalThis.document
  globalThis.document = { cookie: '' }
  try {
    const { default: http, toApiError } = await vite.ssrLoadModule('/src/api/http.ts')
    let csrfCalls = 0
    let postCalls = 0
    axios.get = async () => {
      csrfCalls++
      throw Object.assign(new Error('bad gateway'), {
        response: { status: 502, data: 'Bad Gateway' },
      })
    }
    http.defaults.adapter = async () => {
      postCalls++
      throw new Error('unexpected POST')
    }
    for (let i = 0; i < 2; i++) {
      await assert.rejects(http.post('/users', { loginId: 'test' }), (error) => {
        assert.equal(toApiError(error).message, toApiError({}).message)
        return true
      })
    }
    assert.equal(csrfCalls, 2)
    assert.equal(postCalls, 0)
  } finally {
    axios.get = originalGet
    globalThis.document = originalDocument
    await vite.close()
  }
})
