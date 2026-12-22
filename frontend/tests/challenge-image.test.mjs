import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath, URL } from 'node:url'
import { createServer } from 'vite'

import {
  createLatestOnly,
  draftFile,
  GENERATING_MESSAGE,
  imageSubmitError,
  NOT_GENERATED_MESSAGE,
} from '../src/features/admin/challengeImage.ts'
import { readBlobErrorBody } from '../src/utils/blobErrorBody.ts'

test('직접 올리기는 이미지가 없어도 등록을 막지 않는다', () => {
  assert.equal(imageSubmitError('upload', false, false), '')
  assert.equal(imageSubmitError('upload', false, true), '')
})

test('AI로 만들기는 만들기 전과 만드는 중에 등록을 막는다', () => {
  assert.equal(imageSubmitError('ai', false, false), NOT_GENERATED_MESSAGE)
  assert.equal(imageSubmitError('ai', true, false), GENERATING_MESSAGE)
  assert.equal(imageSubmitError('ai', true, true), GENERATING_MESSAGE)
  assert.equal(imageSubmitError('ai', false, true), '')
})

test('받은 그림은 업로드 검사를 통과하는 challenge-ai.jpg 파일이 된다', () => {
  const file = draftFile(new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' }))
  assert.equal(file.name, 'challenge-ai.jpg')
  assert.equal(file.type, 'image/jpeg')
  assert.equal(file.size, 3)
})

test('취소하거나 새로 부르면 앞선 요청의 결과는 버린다', () => {
  const latest = createLatestOnly()
  const first = latest.start()
  assert.equal(latest.isLatest(first), true)
  latest.cancel()
  assert.equal(latest.isLatest(first), false)
  const second = latest.start()
  const third = latest.start()
  assert.equal(latest.isLatest(second), false)
  assert.equal(latest.isLatest(third), true)
})

test('Blob 으로 온 오류 본문은 toApiError 가 읽는 객체로 바뀐다(429·503)', async () => {
  for (const [status, code] of [
    [429, 'AI_RATE_LIMITED'],
    [503, 'AI_NOT_CONFIGURED'],
  ]) {
    const body = { code, message: `서버 문구 ${status}` }
    const data = new Blob([JSON.stringify(body)], { type: 'application/json' })
    const error = { response: { status, data } }
    assert.equal(await readBlobErrorBody(error), error)
    assert.deepEqual(error.response.data, body)
  }
})

test('JSON 이 아닌 오류 본문은 비워 상태 코드 안내로 넘긴다', async () => {
  const error = { response: { status: 502, data: new Blob(['<html>Bad Gateway</html>']) } }
  await readBlobErrorBody(error)
  assert.equal(error.response.data, undefined)
})

test('응답이 없는 오류는 그대로 돌려준다', async () => {
  const error = new Error('network')
  assert.equal(await readBlobErrorBody(error), error)
  assert.equal(await readBlobErrorBody(null), null)
})

test('generateImageDraft 는 blob 으로 받고, 429·503 의 서버 문구를 toApiError 로 읽게 한다', async () => {
  const vite = await createServer({
    configFile: false,
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true },
    appType: 'custom',
    resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
  })
  const originalDocument = globalThis.document
  globalThis.document = { cookie: 'XSRF-TOKEN=test' }
  try {
    const { default: http, toApiError } = await vite.ssrLoadModule('/src/api/http.ts')
    const { generateImageDraft } = await vite.ssrLoadModule('/src/api/challenges.ts')
    for (const [status, code] of [
      [429, 'AI_RATE_LIMITED'],
      [503, 'AI_NOT_CONFIGURED'],
    ]) {
      http.defaults.adapter = async (config) => {
        assert.equal(config.responseType, 'blob')
        assert.equal(config.skipErrorToast, true)
        const data = new Blob([JSON.stringify({ code, message: `서버 문구 ${status}` })])
        throw Object.assign(new Error('failed'), { config, response: { status, data } })
      }
      await assert.rejects(
        generateImageDraft({ title: '제목', description: '', jobRoleId: 1 }),
        (error) => {
          const read = toApiError(error)
          assert.equal(read.code, code)
          assert.equal(read.message, `서버 문구 ${status}`)
          return true
        },
      )
    }
  } finally {
    globalThis.document = originalDocument
    await vite.close()
  }
})
