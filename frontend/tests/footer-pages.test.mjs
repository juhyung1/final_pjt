import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { FOOTER_PAGES } from '../src/views/legal/footerPages.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

test('하단 정적 쪽 3개: 경로가 겹치지 않고 로그인 없이 열린다', () => {
  assert.deepEqual(
    FOOTER_PAGES.map((p) => p.path),
    ['/about', '/terms', '/privacy'],
  )
  const router = read('../src/router/index.ts')
  const block = router.slice(router.indexOf('FOOTER_PAGES.map'), router.indexOf("path: '/team'"))
  assert.ok(block.includes('footerPage'))
  assert.ok(!block.includes('auth: true'))
})

test('하단 링크: 3개는 RouterLink 밑줄·hover, 문의하기는 링크가 아니다', () => {
  const footer = read('../src/components/layout/AppFooter.vue')
  assert.ok(footer.includes('RouterLink'))
  assert.ok(footer.includes('underline'))
  assert.ok(footer.includes('hover:text-primary-600'))
  assert.ok(footer.includes('CONTACT_LABEL'))
  assert.ok(!/mailto:/.test(footer))
})

test('서비스 소개·이용약관 본문은 자리표시자만 있다(약관 문구를 지어내지 않음)', () => {
  for (const page of FOOTER_PAGES.filter((p) => p.key !== 'privacy')) {
    assert.ok(page.sections.length > 0)
    for (const s of page.sections) assert.match(s.body, /작성 예정/)
  }
})

test('개인정보처리방침: 확인한 사실만 적고, 문의처만 자리표시자다', () => {
  const privacy = FOOTER_PAGES.find((p) => p.key === 'privacy')
  const body = (heading) => privacy.sections.find((s) => s.heading === heading)?.body ?? ''
  assert.match(body('문의처'), /작성 예정/)
  for (const s of privacy.sections.filter((s) => s.heading !== '문의처')) {
    assert.doesNotMatch(s.body, /작성 예정|확인 필요/)
  }
  // 탈퇴·AI·쿠키 문장이 코드 사실(WithdrawalService, 프롬프트 빌더, 쿠키 이름)과 어긋나지 않게 핵심 낱말을 고정한다
  assert.match(body('보관 기간과 삭제'), /로그인 ID는 탈퇴 후에도 남아/)
  assert.match(body('보관 기간과 삭제'), /커뮤니티 글과 댓글/)
  assert.match(body('보관 기간과 삭제'), /90일/)
  assert.match(
    body('외부 AI에 전달되는 정보'),
    /이름, 닉네임, 로그인 ID, 비밀번호는 보내지 않습니다/,
  )
  assert.match(body('쿠키와 접속 기록'), /JSESSIONID/)
  assert.match(body('쿠키와 접속 기록'), /XSRF-TOKEN/)
})

test('비활성 토글 선택 칸은 어두운 글자, 체크박스는 20px 이상', () => {
  assert.ok(
    read('../src/components/common/BaseToggleGroup.vue').includes('disabled:text-primary-700'),
  )
  assert.ok(read('../src/components/common/BaseCheckbox.vue').includes('size-5 '))
})
