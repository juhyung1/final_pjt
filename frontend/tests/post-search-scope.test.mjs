import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { searchInQuery, SEARCH_INS, toSearchIn } from '../src/features/community/postSearchScope.ts'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('검색 범위는 제목+내용(기본)과 제목이고, 모르는 값은 기본값으로 본다', () => {
  assert.deepEqual(
    SEARCH_INS.map((option) => option.label),
    ['제목+내용', '제목'],
  )
  assert.equal(toSearchIn('title'), 'title')
  assert.equal(toSearchIn(''), 'title_body')
  assert.equal(toSearchIn('body'), 'title_body')
})

test('기본 범위는 주소에 남기지 않는다', () => {
  assert.equal(searchInQuery('title_body'), '')
  assert.equal(searchInQuery('title'), 'title')
})

test('검색어가 있을 때만 범위를 서버에 보내고, 제목 검색은 조건 칩에 적는다', () => {
  assert.match(
    read('../src/features/community/composables/usePostList.ts'),
    /searchIn: f\.keyword && f\.searchIn !== DEFAULT_SEARCH_IN \? f\.searchIn : undefined/,
  )
  assert.match(
    read('../src/features/community/postListChips.ts'),
    /filters\.searchIn === 'title' \? '제목: ' : ''/,
  )
})
