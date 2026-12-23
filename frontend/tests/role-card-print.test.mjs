import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { PRINT_PAGE_CSS, applyPrintPage, removePrintPage } from '../src/utils/printPage.ts'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

// 문서 흉내: getElementById·createElement·head.appendChild 만 쓴다.
function fakeDocument() {
  const nodes = []
  return {
    nodes,
    getElementById: (id) => nodes.find((n) => n.id === id) ?? null,
    createElement: () => ({
      id: '',
      textContent: '',
      remove() {
        nodes.splice(nodes.indexOf(this), 1)
      },
    }),
    head: { appendChild: (n) => nodes.push(n) },
  }
}

test('인쇄 용지는 A4·여백 0 이라 브라우저 머리글·바닥글이 자리를 잃는다', () => {
  assert.match(PRINT_PAGE_CSS, /size: A4/)
  assert.match(PRINT_PAGE_CSS, /margin: 0/)
})

test('@page 규칙은 한 번만 붙고, 떼면 사라진다', () => {
  const doc = fakeDocument()
  applyPrintPage(doc)
  applyPrintPage(doc)
  assert.equal(doc.nodes.length, 1)
  assert.equal(doc.nodes[0].textContent, PRINT_PAGE_CSS)
  removePrintPage(doc)
  assert.equal(doc.nodes.length, 0)
  removePrintPage(doc) // 없어도 오류가 없다
})

test('카드 화면은 열려 있는 동안만 @page 를 붙이고 인쇄 안쪽 여백을 직접 준다', () => {
  const composable = read('../src/features/analysis/composables/useRoleCard.ts')
  assert.match(composable, /onMounted\(applyPrintPage\)/)
  assert.match(composable, /onBeforeUnmount\(\(\) => removePrintPage\(\)\)/)
  assert.match(composable, /window\.print\(\)/)
  // 인쇄 창을 저절로 여는 코드는 넣지 않는다: print() 는 printCard 안 한 곳뿐이다.
  assert.equal((composable.match(/window\.print\(\)/g) ?? []).length, 1)
  assert.match(read('../src/views/record/RoleCardView.vue'), /print:p-\[15mm\]/)
})

test('카드 점수에는 단위(%)가 붙고, 값이 없으면 "미확인"이다', () => {
  assert.match(
    read('../src/components/analysis/AxisBar.vue'),
    /value === null \? '미확인' : `\$\{percent\}%`/,
  )
  assert.match(read('../src/components/analysis/RoleCardRole.vue'), /: '미확인'/)
})

test('카드는 화면에서 남색, 인쇄할 때 흰 바탕이다', () => {
  const preview = read('../src/components/analysis/RoleCardPreview.vue')
  assert.match(preview, /bg-ink [^"]*text-white[^"]*print:bg-surface print:text-ink/)
})

test('인쇄한 카드는 A4·Letter 한 쪽에 들어가는 높이다', () => {
  const preview = read('../src/components/analysis/RoleCardPreview.vue')
  // 쪽 높이 예산: RoleCardView 안쪽 여백(15mm×2) + 카드 최소 높이가 A4 보다 Letter 높이(279mm)에서도 한 쪽에 들어가야 한다.
  // 바깥 <main> 의 위·아래 여백(pt-9 pb-14)은 인쇄할 때 0 이라 예산에 없다(아래 PRINT_PAGE_CSS). 쪽이 더 낮으면 100vh 에 맞춰 줄어든다.
  const minHeight = preview.match(/print:min-h-\[min\((\d+)mm,calc\(100vh_-_(\d+)mm\)\)\]/)
  assert.ok(minHeight, '카드 최소 높이는 min(Nmm, 100vh - Mmm) 이어야 한다')
  const [cardMm, reservedMm] = [Number(minHeight[1]), Number(minHeight[2])]
  assert.ok(reservedMm >= 30, '뺄 값은 RoleCardView 안쪽 여백 위·아래 30mm 이상이어야 한다')
  assert.ok(cardMm + 30 <= 279 - 5, `${cardMm}mm 카드는 Letter 높이 쪽에 5mm 여유를 못 남긴다`)
  assert.match(read('../src/components/layout/AppLayout.vue'), /'container pt-9 pb-14 print:py-0'/)
  assert.match(PRINT_PAGE_CSS, /@media print \{ #main \{ padding-block: 0; \} \}/)
  assert.match(preview, /<footer class="mt-auto/)
})
