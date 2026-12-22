import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

// 12/21 QA 2차 4번: 관심 공고로 저장한 공고의 상세에서도 관심 공고를 취소할 수 있어야 한다(전에는 "관심 공고 ✓" 눌림 불가뿐이었다).
// 서버 상세가 scrapId 를 주고, 취소는 관심 공고 목록 삭제와 같은 DELETE /scraps/{id} 를 쓴다.
// api·composable·mock 은 http 를 끌어와 시험에서 바로 부를 수 없어 글자로 확인한다.
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const cancel = read('../src/features/posting/composables/useScrapCancel.ts')
const form = read('../src/features/posting/composables/useScrapForm.ts')
const view = read('../src/views/job/PostingDetailView.vue')
const actions = read('../src/components/posting/PostingActions.vue')
const list = read('../src/views/job/ScrapListView.vue')

test('공고 응답의 scrapId 는 서버가 숫자를 줄 때만 숫자고 없으면 null 이다', () => {
  assert.match(
    read('../src/api/postings.ts'),
    /scrapId: typeof item\.scrapId === 'number' \? item\.scrapId : null,/,
  )
  const types = read('../src/types/posting.ts')
  assert.match(types, /scrapId\?: number \| null/)
  assert.match(types, /\n {2}scrapId: number \| null\n/)
})

test('취소는 목록 삭제와 같은 deleteScrap(DELETE /scraps/{id}) 이고 실패하면 오류 문구를 둔다', () => {
  assert.match(cancel, /import \{ deleteScrap \} from '@\/api\/scraps'/)
  assert.match(cancel, /await deleteScrap\(target\)/)
  assert.match(cancel, /onCancelled\(target\)/)
  assert.match(cancel, /error\.value = err\.message/)
  // 다른 곳에서 이미 지웠으면(404) 저장 전 상태로 맞춘다.
  assert.match(cancel, /err\.status === 404/)
  // 처리 중에는 한 번만
  assert.match(cancel, /if \(isCancelling\.value \|\| target === null\) return/)
})

test('저장하면 scrapId 를 받고, 취소하면 저장 전 상태로 돌아가 다시 저장할 수 있다', () => {
  assert.match(form, /const created = await createScrap\(/)
  assert.match(form, /localScrapId\.value = created\.id/)
  assert.match(
    form,
    /function markCancelled\(id: number\) \{\s*if \(scrapId\.value !== id\) return\s*localScrapId\.value = null\s*result\.value = null/,
  )
  // 취소한 뒤(localScrapId === null)에는 서버가 준 scrapped 대신 이 화면의 취소를 따른다
  assert.match(
    form,
    /localScrapId\.value !== undefined\s*\? localScrapId\.value !== null \|\| result\.value === 'duplicate'/,
  )
  // 이미 있음(409)이면 서버의 scrapId 를 다시 받아 와 취소할 수 있게 한다
  assert.match(
    form,
    /result\.value = 'duplicate'\s*localScrapId\.value = undefined\s*void reload\(\)/,
  )
  assert.match(form, /return \{[^}]*\bscrapId\b[^}]*\bmarkCancelled\b[^}]*\}/)
})

test('상세는 저장한 공고에 "관심 공고 취소"를 보이고 확인창을 거친다', () => {
  assert.match(
    actions,
    /<BaseButton v-if="isSaved && canCancel" variant="ghost" @click="\$emit\('cancel'\)">\s*관심 공고 취소/,
  )
  assert.match(view, /const scrap = useScrapForm\(posting, id, detail\.load\)/)
  assert.match(view, /const unsave = useScrapCancel\(scrap\.scrapId, scrap\.markCancelled\)/)
  assert.match(view, /:can-cancel="scrap\.scrapId\.value !== null"/)
  assert.match(view, /@cancel="unsave\.ask"/)
  assert.match(view, /<BaseConfirm\s+v-model="unsave\.isOpen\.value"\s+title="관심 공고 취소"/)
  assert.match(view, /:error="unsave\.error\.value"/)
})

// 12/22: 서버는 scrap 과 함께 저장할 때 자동으로 넣은 마감 일정(source='SCRAP')도 지운다. "내 일정은 그대로 남아요"는 틀린 안내였다.
test('상세의 취소와 목록의 삭제 확인창은 자동 마감 일정이 함께 지워지고 직접 만든 것은 남는다고 안내한다', () => {
  const told =
    /저장 이유·메모와 자동으로 넣은 마감 일정이 지워져요\. 지원 상태·지원 메모와 직접 만들거나 고친 일정은 남아요\./
  assert.match(view, told)
  assert.match(list, told)
  assert.doesNotMatch(view, /내 일정은 그대로 남아요/)
  assert.match(view, /:error="unsave\.error\.value"/)
})

test('mock 도 상세에 scrapId 를 주고 취소(DELETE) 뒤 다시 저장할 수 있다', () => {
  const mock = read('../src/api/mock/postings.js')
  assert.match(
    mock,
    /\.\.\.\(withBody \? \{ scrapId: scrappedIds\?\.get\(posting\.id\) \?\? null \} : \{\}\)/,
  )
  assert.match(
    mock,
    /scraps\.filter\(\(s\) => s\.owner === viewer\)\.map\(\(s\) => \[s\.postingId, s\.id\]\)/,
  )
  assert.match(mock, /if \(method === 'delete'\) \{\s*scraps\.splice\(index, 1\)/)
})
