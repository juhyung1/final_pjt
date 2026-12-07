import assert from 'node:assert/strict'
import test from 'node:test'
import { coverSourceLink } from '../src/features/posting/coverSourceLink.ts'

test('http, https 주소는 그대로 돌려준다', () => {
  assert.equal(coverSourceLink('https://example.com/jobs/1?a=1'), 'https://example.com/jobs/1?a=1')
  assert.equal(coverSourceLink('http://example.com/jobs/1'), 'http://example.com/jobs/1')
})

test('앞뒤 공백은 지우고 돌려준다', () => {
  assert.equal(coverSourceLink('  https://example.com/a  '), 'https://example.com/a')
})

test('주소가 없거나 비어 있으면 null', () => {
  assert.equal(coverSourceLink(undefined), null)
  assert.equal(coverSourceLink(null), null)
  assert.equal(coverSourceLink(''), null)
  assert.equal(coverSourceLink('   '), null)
})

test('javascript:, data:, file:, ftp: 같은 다른 방식은 null', () => {
  assert.equal(coverSourceLink('javascript:alert(1)'), null)
  assert.equal(coverSourceLink('JavaScript:alert(1)'), null)
  assert.equal(coverSourceLink('data:text/html,<script>alert(1)</script>'), null)
  assert.equal(coverSourceLink('file:///etc/passwd'), null)
  assert.equal(coverSourceLink('ftp://example.com/a'), null)
})

test('주소 모양이 아닌 글이나 상대 경로는 null', () => {
  assert.equal(coverSourceLink('example.com/jobs'), null)
  assert.equal(coverSourceLink('/postings/1'), null)
  assert.equal(coverSourceLink('원문 없음'), null)
})
