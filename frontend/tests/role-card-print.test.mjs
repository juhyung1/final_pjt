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

test('카드 점수에는 단위(/ 100)가 붙고 근거 부족에는 붙지 않는다', () => {
  const preview = read('../src/components/analysis/RoleCardPreview.vue')
  assert.match(preview, /v-if="axis\.value !== null"[^>]*>\s*\/ 100/)
  // 쪽 높이 예산: 카드 최소 높이 + RoleCardView 안쪽 여백(15mm×2) + AppLayout <main> 위·아래 여백(pt-9 + pb-14 = 92px ≈ 24.3mm) < 297mm
  const minHeight = Number(preview.match(/print:min-h-\[(\d+)mm\]/)?.[1])
  assert.ok(minHeight > 0)
  const mainPaddingMm = ((9 + 14) * 4 * 25.4) / 96
  assert.ok(minHeight + 30 + mainPaddingMm < 297, `${minHeight}mm 카드는 A4 한 쪽을 넘는다`)
  assert.match(read('../src/components/layout/AppLayout.vue'), /class="container pt-9 pb-14 focus:outline-none"/)
  assert.match(preview, /<footer class="mt-auto/)
})
