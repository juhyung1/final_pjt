import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

// 12/21 QA 13번: 피드백은 지우기만 됐다. 쓴 사람이 고칠 수 있게 하고, 고친 피드백에는 "(수정됨)"을 붙인다.
// 컴포넌트·composable 은 http 클라이언트를 끌어와 시험에서 바로 부를 수 없어 글자로 확인한다(규칙은 team-rules·team-mock 시험).
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('API: PATCH /feedbacks/{id} 로 다듬은 글을 보내고, 응답의 updatedAt 을 읽는다', () => {
  const api = read('src/api/teams.ts')
  assert.match(
    api,
    /http\.patch<RawFeedback>\(`\/feedbacks\/\$\{id\}`, \{ body: body\.trim\(\) \}\)/,
  )
  assert.match(api, /updatedAt: item\.updatedAt \?\? null/)
})

test('목록: 고친 피드백은 "(수정됨)", 내 피드백에는 수정 버튼, 고치는 줄은 editor 칸으로 바뀐다', () => {
  const list = read('src/components/team/FeedbackList.vue')
  assert.match(list, /<span v-if="item\.updatedAt" class="text-xs">\(수정됨\)<\/span>/)
  assert.match(list, /v-if="actions\.canEdit"[\s\S]*?@click="\$emit\('edit', item\)"[\s\S]*?수정/)
  assert.match(
    list,
    /<div v-if="editingId === item\.id" class="mt-2">\s*<slot name="editor" :item="item" \/>/,
  )
  // 고치기가 끝나면(저장·취소) 그 줄의 수정 버튼으로 초점을 돌린다
  assert.match(list, /document\.getElementById\(editButtonId\(before\)\)\?\.focus\(\)/)
})

test('공유된 작업 줄은 SharedFeedbackList 로 고치기를 붙이고, 고친 결과로 목록 줄을 바꾼다', () => {
  const item = read('src/components/team/TeamSharedItem.vue')
  assert.match(item, /<SharedFeedbackList[\s\S]*?@updated="f\.replaceItem"[\s\S]*?@stale="f\.load"/)
  const shared = read('src/components/team/SharedFeedbackList.vue')
  assert.match(
    shared,
    /label="피드백 고치기"[\s\S]*?cancelable[\s\S]*?@submit="edit\.saveEdit"[\s\S]*?@cancel="edit\.cancelEdit"/,
  )
  const edit = read('src/features/team/composables/useFeedbackEdit.ts')
  assert.match(edit, /onSaved\(await updateFeedback\(id, editDraft\.value\)\)/)
  // 그 사이 지워졌거나 공유가 꺼졌으면(404), 채택됐으면(409) 목록을 다시 받는다
  assert.match(edit, /if \(err\.status === 404 \|\| err\.status === 409\) onStale\(\)/)
  assert.match(edit, /watch\(editDraft,[\s\S]*refreshShownError\(/)
})

test('고친 글을 저장하는 동안에는 다른 줄을 열거나 닫지 않는다(저장이 끝날 때 다른 편집기가 닫히지 않게)', () => {
  const edit = read('src/features/team/composables/useFeedbackEdit.ts')
  assert.match(edit, /function startEdit\(item: Feedback\) \{\s*if \(editSaving\.value\) return/)
  assert.match(edit, /function cancelEdit\(\) \{\s*if \(editSaving\.value\) return/)
  // 화면에서도 저장 중에는 모든 줄의 "수정" 버튼을 잠근다
  assert.match(
    read('src/components/team/SharedFeedbackList.vue'),
    /:edit-locked="edit\.editSaving\.value"/,
  )
  assert.match(
    read('src/components/team/FeedbackList.vue'),
    /:disabled="busyId === item\.id \|\| editLocked"/,
  )
})

test('글 칸은 쓰기·고치기가 같은 FeedbackForm 을 쓰고, 고치기는 열리면 초점을 받고 Esc 로 닫는다', () => {
  const form = read('src/components/team/FeedbackForm.vue')
  assert.match(form, /if \(cancelable\) form\.value\?\.querySelector\('textarea'\)\?\.focus\(\)/)
  assert.match(form, /@keydown\.esc="onEscape"/)
  // 새로 쓰기는 SharedFeedbackWriter 가 "피드백 작성하기" 버튼 뒤에 같은 FeedbackForm 을 연다(12/21 다 같이 수정)
  assert.match(
    read('src/components/team/TeamSharedItem.vue'),
    /<SharedFeedbackWriter\s+v-if="f\.writable\.value"/,
  )
  assert.match(read('src/components/team/SharedFeedbackWriter.vue'), /<FeedbackForm\s+v-if="isOpen"/)
})
