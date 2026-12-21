import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

// 12/21 QA 3차 3번: 상단 이전 링크는 부모가 flex-col 이어도 한 줄 전체로 늘어나지 않고 글자 폭만큼만 차지한다.
const root = fileURLToPath(new URL('..', import.meta.url))
const read = (path) => readFileSync(join(root, path), 'utf8')

test('이전 링크는 w-fit 으로 글자 폭만큼만 차지하고 높이·여백·호버는 그대로다', () => {
  const src = read('src/components/common/BaseBackLink.vue')
  const classes = src.match(/<RouterLink[^>]*class="([^"]*)"/s)?.[1].split(/\s+/) ?? []
  assert.ok(classes.includes('w-fit'), 'w-fit 이 없으면 flex-col 부모에서 한 줄 전체로 늘어난다')
  for (const keep of [
    'inline-flex',
    'min-h-8',
    'max-md:min-h-11',
    'py-1',
    'pr-2',
    'pl-1',
    'rounded-md',
    'hover:bg-primary-50',
  ]) {
    assert.ok(classes.includes(keep), `${keep} 는 그대로 둔다`)
  }
  assert.ok(!classes.some((c) => /^(w-full|flex-1|grow)$/.test(c)))
})
