import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { CONTACT_EMAIL, FOOTER_PAGES } from '../src/views/legal/footerPages.ts'
import { displayNickname } from '../src/utils/withdrawnLabel.ts'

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

test('하단 링크: 3개는 RouterLink, 모두 회색·밑줄 없음·hover 는 글자색만, 문의하기는 메일 주소가 있을 때만 mailto 링크다', () => {
  const footer = read('../src/components/layout/AppFooter.vue')
  assert.ok(footer.includes('RouterLink'))
  // 12/21 QA 3차 2번: 링크 4개(RouterLink 반복 1 + 문의하기 1 = 코드상 2곳)는 회색(text-muted)·밑줄 없음
  assert.ok(!footer.includes('underline'))
  assert.ok(!footer.includes('text-primary-600'))
  assert.equal(footer.match(/class="text-text-muted [^"]*hover:text-text"/g)?.length, 2)
  assert.ok(footer.includes('CONTACT_LABEL'))
  // 주소는 footerPages.ts 의 상수 한 곳에만 둔다(푸터에 직접 쓰지 않는다). 비어 있으면 링크를 그리지 않는다.
  assert.ok(footer.includes('v-if="CONTACT_EMAIL"'))
  assert.ok(footer.includes('mailto:${CONTACT_EMAIL}'))
  assert.ok(!/mailto:[^\s$]/.test(footer))
  assert.match(CONTACT_EMAIL, /^$|^[^\s@]+@[^\s@]+\.[^\s@]+$/)
})

test('서비스 소개·이용약관 본문: 자리표시자가 남지 않고, 상용 서비스·법률 검토라고 주장하지 않는다', () => {
  for (const page of FOOTER_PAGES.filter((p) => p.key !== 'privacy')) {
    assert.ok(page.sections.length > 0)
    for (const s of page.sections) assert.doesNotMatch(s.body, /작성 예정|확인 필요/)
  }
  const terms = FOOTER_PAGES.find((p) => p.key === 'terms')
  const all = terms.sections.map((s) => s.body).join(' ')
  assert.match(all, /상용 서비스가 아니에요/)
  assert.match(all, /법률 검토를 받은 문서가 아니고/)
  assert.match(all, /보장하지 않아요/)
  // AI 하루 한도는 application.yml 의 기본값과 같아야 한다
  assert.match(all, /하루 20회/)
  assert.match(
    read('../../backend/src/main/resources/application.yml'),
    /daily-limit: \$\{AI_DAILY_LIMIT:20\}/,
  )
})

test('개인정보처리방침: 확인한 사실만 적고, 문의처는 메일 주소가 없으면 자리표시자다', () => {
  const privacy = FOOTER_PAGES.find((p) => p.key === 'privacy')
  const body = (heading) => privacy.sections.find((s) => s.heading === heading)?.body ?? ''
  if (CONTACT_EMAIL) assert.ok(body('문의처').includes(CONTACT_EMAIL))
  else assert.match(body('문의처'), /작성 예정/)
  for (const s of privacy.sections.filter((s) => s.heading !== '문의처')) {
    assert.doesNotMatch(s.body, /작성 예정|확인 필요/)
  }
  // 탈퇴·AI·쿠키 문장이 코드 사실(WithdrawalService, 프롬프트 빌더, 쿠키 이름)과 어긋나지 않게 핵심 낱말을 고정한다
  assert.match(body('보관 기간과 삭제'), /탈퇴한 아이디로는 다시 가입할 수 없습니다/)
  assert.match(body('보관 기간과 삭제'), /탈퇴 뒤에도 쓴 커뮤니티 글과 댓글/)
  assert.match(body('보관 기간과 삭제'), /"탈퇴한 회원"으로 표시/)
  assert.match(body('보관 기간과 삭제'), /탈퇴 전에 먼저 지워/)
  assert.match(body('보관 기간과 삭제'), /90일/)
  assert.match(
    body('외부 AI에 전달되는 정보'),
    /이름, 닉네임, 로그인 ID, 비밀번호는 보내지 않습니다/,
  )
  assert.match(body('외부 AI에 전달되는 정보'), /이름·전화번호·이메일 같은 연락처는 쓰지 마세요/)
  // 로그·백업 숫자는 배포 설정과 맞아야 한다: compose.production.yml 의 max-size·max-file, deploy/oci/update.sh 의 KEEP_BACKUPS
  assert.match(body('로그·백업 보관'), /10MB, 최대 3개/)
  assert.match(body('로그·백업 보관'), /종류마다 최근 7개/)
  assert.match(body('로그·백업 보관'), /백업이 밀려나 지워질 때까지는 백업에 남습니다/)
  assert.match(body('쿠키와 접속 기록'), /JSESSIONID/)
  assert.match(body('쿠키와 접속 기록'), /XSRF-TOKEN/)
})

test('비활성 토글 선택 칸은 어두운 글자, 체크박스는 20px 이상', () => {
  assert.ok(
    read('../src/components/common/BaseToggleGroup.vue').includes('disabled:text-primary-700'),
  )
  assert.ok(read('../src/components/common/BaseCheckbox.vue').includes('size-5 '))
})

test('로그·백업 방침 숫자가 배포 설정과 같다', () => {
  const compose = read('../../compose.production.yml')
  assert.match(compose, /max-size: "10m"/)
  assert.match(compose, /max-file: "3"/)
  assert.match(read('../../deploy/oci/update.sh'), /^KEEP_BACKUPS=7$/m)
  assert.match(read('../../deploy/oci/backup.sh'), /^KEEP_DAILY=7$/m)
})

test('AI 입력 안내 한 줄은 hint 로 넘겨 aria-describedby 로 이어진다', () => {
  const notice = read('../src/utils/aiInputNotice.ts')
  assert.ok(notice.includes('이름·전화번호·이메일 같은 연락처는 쓰지 마세요'))
  for (const f of [
    '../src/components/posting/CoverInputPanel.vue',
    '../src/components/posting/CoverDraftPanel.vue',
    '../src/components/experiment/RetroForm.vue',
    '../src/features/experience/components/ExperienceFormFields.vue',
  ]) {
    assert.ok(read(f).includes('AI_INPUT_NOTICE'), f)
  }
  // BaseTextarea 가 hint 를 aria-describedby 로 입력칸에 잇는다
  assert.ok(
    read('../src/components/common/BaseTextarea.vue').includes('describedByIds(id, error, hint)'),
  )
})

test('탈퇴한 회원 표시: 서버 닉네임을 화면에서 "탈퇴한 회원"으로 바꾸고, 탈퇴 안내 문구가 있다', () => {
  assert.ok(read('../src/api/posts.ts').includes('nickname: WITHDRAWN_MEMBER_LABEL'))
  assert.ok(
    read('../src/features/account/components/WithdrawCard.vue').includes(
      '작성한 글·댓글은 남아요. 남기고 싶지 않다면 탈퇴 전에 먼저 지워 주세요.',
    ),
  )
})

test('displayNickname: 서버의 탈퇴 닉네임만 바꾸고 다른 닉네임은 그대로 둔다', () => {
  assert.equal(displayNickname('탈퇴한 사용자'), '탈퇴한 회원')
  assert.equal(displayNickname('운영자'), '운영자')
})
