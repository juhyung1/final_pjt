import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import {
  filterLivePostings,
  liveFilterOptions,
  sortRegionOptions,
} from '../src/features/posting/liveFilter.ts'

// 12/21 QA 10번: 실시간 공공기관 탭을 등록 공고 목록 보기와 같은 짜임(붙는 검색 줄 · 오른쪽 필터 카드 · 결과 머리)으로 바꾼다.
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const posting = (id, hireTypes, regions, endDate = null) => ({
  id,
  title: `공고 ${id}`,
  institution: '기관',
  hireTypes,
  recruitType: '신입',
  regions,
  startDate: null,
  endDate,
  sourceUrl: '',
})
const items = [
  posting(1, ['정규직'], ['서울']),
  posting(2, ['정규직', '무기계약직'], ['대전', '서울']),
  posting(3, ['비정규직'], ['대전']),
  posting(4, ['정규직', '정규직'], []),
]

test('고를 수 있는 값은 공고 수가 많은 순(같으면 가나다순)이고 한 공고 안의 중복은 한 번만 센다', () => {
  assert.deepEqual(liveFilterOptions(items, 'hireTypes'), [
    { value: '정규직', count: 3 },
    { value: '무기계약직', count: 1 },
    { value: '비정규직', count: 1 },
  ])
  assert.deepEqual(liveFilterOptions(items, 'regions'), [
    { value: '대전', count: 2 },
    { value: '서울', count: 2 },
  ])
})

test('이미 고른 값이 새 목록에 없으면 0건으로 남아 풀 수 있다', () => {
  assert.deepEqual(liveFilterOptions(items, 'regions', ['부산', '서울']).at(-1), {
    value: '부산',
    count: 0,
  })
})

test('한 칸 안은 하나라도 맞으면(OR), 고용 형태와 지역은 둘 다 맞아야(AND) 남는다', () => {
  const ids = (selection) => filterLivePostings(items, selection).map((p) => p.id)
  assert.deepEqual(ids({ hireTypes: [], regions: [] }), [1, 2, 3, 4])
  assert.deepEqual(ids({ hireTypes: ['무기계약직', '비정규직'], regions: [] }), [2, 3])
  assert.deepEqual(ids({ hireTypes: ['정규직'], regions: ['대전'] }), [2])
  assert.deepEqual(ids({ hireTypes: [], regions: ['부산'] }), [])
})

test('고용 형태·지역은 주소 쿼리(hire·region)에 두고, 바꾸지 않은 조건은 이어받는다', () => {
  const src = read('../src/features/posting/composables/useLivePostings.ts')
  assert.match(src, /const hireTypes = computed\(\(\) => many\(route\.query\.hire\)\)/)
  assert.match(src, /const regions = computed\(\(\) => many\(route\.query\.region\)\)/)
  assert.match(
    src,
    /keyword: keyword\.value,\s*hire: hireTypes\.value,\s*region: regions\.value,\s*always: alwaysOpen\.value,\s*page: 0,\s*\.\.\.patch,/,
  )
  // 쪽은 거른 목록으로 나눈다
  assert.match(src, /Math\.ceil\(filtered\.value\.length \/ LIVE_PAGE_SIZE\)/)
  assert.match(
    src,
    /const resetFilters = \(\) => setQuery\(\{ keyword: '', hire: \[\], region: \[\], always: false \}\)/,
  )
})

test('실시간 탭은 등록 공고처럼 검색창의 필터 버튼으로 필터 창을 연다', () => {
  const panel = read('../src/components/posting/LivePostingPanel.vue')
  assert.match(
    panel,
    /<BaseSearchBar[\s\S]*?:filter-count="isCalendar \? undefined : filterCount"[\s\S]*?<template #filter="\{ close \}">\s*<LiveFilterPanel[\s\S]*?<\/BaseSearchBar>/,
  )
  assert.doesNotMatch(panel, /BaseCollapse/)
  assert.match(panel, /<LiveFilterPanel/)
  assert.equal(
    existsSync(new URL('../src/components/posting/LiveSearchPanel.vue', import.meta.url)),
    false,
  )
  const filter = read('../src/components/posting/LiveFilterPanel.vue')
  assert.match(filter, /class="w-full shrink-0 self-start"/)
  assert.match(filter, /v-for="word in LIVE_KEYWORDS"/)
  assert.match(filter, /:label="`\$\{option\.value\} \(\$\{option\.count\}\)`"/)
})

test('상시채용만 켜면 마감일이 없는 공고만 남고 다른 조건과 함께 AND 로 적용된다', () => {
  const list = [
    posting(1, ['정규직'], ['서울'], '2026-12-31'),
    posting(2, ['정규직'], ['대전'], null),
    posting(3, ['비정규직'], ['대전'], null),
  ]
  const ids = (selection) => filterLivePostings(list, selection).map((p) => p.id)
  assert.deepEqual(ids({ hireTypes: [], regions: [] }), [1, 2, 3])
  assert.deepEqual(ids({ hireTypes: [], regions: [], alwaysOpen: false }), [1, 2, 3])
  assert.deepEqual(ids({ hireTypes: [], regions: [], alwaysOpen: true }), [2, 3])
  assert.deepEqual(ids({ hireTypes: ['정규직'], regions: [], alwaysOpen: true }), [2])
})

test('상시채용은 주소 쿼리(always=true)에 두고 필터 수·초기화에 들어간다', () => {
  const src = read('../src/features/posting/composables/useLivePostings.ts')
  assert.match(src, /const alwaysOpen = computed\(\(\) => one\(route\.query\.always\) === 'true'\)/)
  assert.match(src, /if \(next\.always\) query\.always = 'true'/)
  assert.match(src, /\(alwaysOpen\.value \? 1 : 0\)/)
  const filter = read('../src/components/posting/LiveFilterPanel.vue')
  assert.match(filter, /label="상시채용"/)
})

test('지역은 건수와 상관없이 늘 같은 순서로 놓고, 모르는 이름은 뒤에 둔다', () => {
  const options = ['제주', '기타', '부산', '경기', '서울'].map((value, count) => ({ value, count }))
  assert.deepEqual(
    sortRegionOptions(options).map((option) => option.value),
    ['서울', '경기', '부산', '제주', '기타'],
  )
})

test('지역의 "전국"은 지역 조건만 푼다', () => {
  const filter = read('../src/components/posting/LiveFilterPanel.vue')
  assert.match(filter, /:aria-pressed="regions\.length === 0"/)
  assert.match(
    read('../src/features/posting/composables/useLivePostings.ts'),
    /const clearRegions = \(\) => setQuery\(\{ region: \[\] \}\)/,
  )
})
