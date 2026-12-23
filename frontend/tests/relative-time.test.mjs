import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { absoluteDate, absoluteDateTime, relativeTime } from '../src/utils/relativeTime.ts'

const now = new Date(2026, 11, 8, 15, 0, 0) // 2026-12-08 15:00 (로컬)
const ago = (ms) => new Date(now.getTime() - ms)
const MIN = 60_000
const HOUR = 60 * MIN

test('relativeTime: 1분 미만은 방금 전, 이후 분·시간 단위', () => {
  assert.equal(relativeTime(ago(30_000), now), '방금 전')
  assert.equal(relativeTime(ago(5 * MIN), now), '5분 전')
  assert.equal(relativeTime(ago(59 * MIN), now), '59분 전')
  assert.equal(relativeTime(ago(3 * HOUR), now), '3시간 전')
})

test('relativeTime: 달력상 하루 전은 어제(시간이 24시간 안 지났어도)', () => {
  assert.equal(relativeTime(new Date(2026, 11, 7, 23, 30), now), '어제')
  assert.equal(relativeTime(new Date(2026, 11, 7, 1, 0), now), '어제')
})

test('relativeTime: 2~7일은 N일 전, 7일을 넘으면 절대 날짜', () => {
  assert.equal(relativeTime(new Date(2026, 11, 6, 9, 0), now), '2일 전')
  assert.equal(relativeTime(new Date(2026, 11, 1, 9, 0), now), '7일 전')
  assert.equal(relativeTime(new Date(2026, 10, 30, 9, 0), now), '2026.11.30')
})

test('relativeTime: 미래 시각은 방금 전, 잘못된 값은 빈 문자열', () => {
  assert.equal(relativeTime(new Date(now.getTime() + HOUR), now), '방금 전')
  assert.equal(relativeTime('not a date', now), '')
})

test('absoluteDate·absoluteDateTime: 로컬 시간대 기준 표기', () => {
  assert.equal(absoluteDate(new Date(2026, 0, 5, 9, 7)), '2026.01.05')
  assert.equal(absoluteDateTime(new Date(2026, 0, 5, 9, 7)), '2026.01.05 09:07')
  assert.equal(absoluteDate('x'), '')
})

test('글 목록·상세·댓글은 같은 시각 표기를 쓰고, 표기는 켜 둔 동안 다시 계산한다', () => {
  const src = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
  for (const name of ['PostListItem', 'PostDetailHeader', 'PostCommentItem']) {
    assert.match(
      src(`../src/features/community/components/${name}.vue`),
      /<BaseRelativeTime [^>]*:value="(post|comment)\.createdAt"/,
    )
  }
  assert.match(
    src('../src/components/common/BaseRelativeTime.vue'),
    /relativeTime\(value, now\.value\)/,
  )
})
