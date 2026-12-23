// 12/21 QA: 운영자는 커뮤니티 글을 상단에 고정한다. 서버 규칙(운영자만 true, 빼면 그대로, 고정 글이 목록 맨 위)은
// 백엔드 PostApiTest 가 확인하고, 여기서는 화면 연결을 소스로 확인한다(api·mock 파일은 확장자 없는 import 라 node 로 직접 부를 수 없다).
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

test('글 응답의 pinned 를 읽고, 폼에 값이 있을 때만 pinned 를 보낸다', () => {
  const src = read('../src/api/posts.ts')
  assert.match(src, /pinned: item\.pinned === true/)
  assert.match(src, /typeof form\.pinned === 'boolean' \? \{ pinned: form\.pinned \} : \{\}/)
})

test('상단 고정 칸은 운영자에게만 보이고, 수정 화면은 글의 고정 상태로 채운다', () => {
  const fields = read('../src/features/community/components/PostFormFields.vue')
  assert.match(fields, /<div v-if="canPin"[^>]*>\s*<BaseCheckbox v-model="form\.pinned"/)
  const form = read('../src/features/community/composables/usePostForm.ts')
  assert.match(form, /canPin: computed\(\(\) => auth\.isAdmin\)/)
  assert.match(form, /pinned: post\.pinned,/)
  assert.match(form, /anonymous: false,\s*pinned: false,/)
  const view = read('../src/views/community/PostFormView.vue')
  assert.match(view, /:can-pin="post\.canPin\.value"/)
})

test('고정 글은 목록 한 줄과 상세 머리에 "고정"으로 읽히는 압정 아이콘을 단다', () => {
  const pin = /<span v-if="post\.pinned"[^>]*title="고정">\s*<BaseIcon name="pin" label="고정"/
  const item = read('../src/features/community/components/PostListItem.vue')
  assert.match(item, pin)
  assert.match(item, /post\.pinned && 'bg-primary-100\/60'/)
  const header = read('../src/features/community/components/PostDetailHeader.vue')
  assert.match(header, pin)
  assert.match(read('../src/utils/icons.ts'), /\bpin: \{/)
})

test('mock 도 서버와 같은 고정 규칙을 따른다', () => {
  const mock = read('../src/api/mock/posts.js')
  assert.match(mock, /body\.pinned === true && user\?\.role !== 'ADMIN'/)
  assert.match(mock, /'PIN_ADMIN_ONLY'/)
  assert.match(mock, /\.sort\(byPinThenSort\(sort\)\)/)
  assert.match(mock, /p\.pinnedAt = p\.pinnedAt \?\? now\(\)/)
})
