import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')

test('index.html: 메신저 크롤러용 정적 og 태그', () => {
  assert.match(html, /<meta property="og:site_name" content="Fitroute">/)
  assert.match(html, /<meta property="og:title" content="Fitroute">/)
  assert.match(html, /<meta property="og:description" content="[^"]+">/)
  assert.match(html, /<meta property="og:type" content="website">/)
  assert.match(html, /<meta name="description" content="[^"]+">/)
  assert.match(html, /<meta name="twitter:card" content="summary">/)
})

test('index.html: IP 하드코딩 og:url 없음', () => {
  assert.doesNotMatch(html, /<meta property="og:url"/)
})
