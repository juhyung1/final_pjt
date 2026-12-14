import type { AdminPostingForm } from '@/types/admin'

// A-01 공고 등록·수정 입력창의 제출 전 검사. 서버(AdminPostingService.validate)와 같은 기준이다:
// 제목·회사 1~255자, 직무 선택, 본문(공백만이면 빈 것)·원문 링크(http(s) 주소) 필수,
// 마감일은 "상시 채용"이 아니면 필수이고 게시일보다 빠르지 않게(둘 다 있을 때만). 게시일은 선택이다.
export const POSTING_TEXT_MAX = 255
export const POSTING_URL_MAX = 2048

/** 칸 이름 → 오류 문구. 오류가 없는 칸은 들어 있지 않다. */
export function validateAdminPostingForm(form: AdminPostingForm): Record<string, string> {
  const errors: Record<string, string> = {}
  const title = form.title.trim()
  if (!title) errors.title = '제목을 입력해 주세요.'
  else if (title.length > POSTING_TEXT_MAX)
    errors.title = `제목은 ${POSTING_TEXT_MAX}자 이하로 입력해 주세요.`
  const company = form.company.trim()
  if (!company) errors.company = '회사를 입력해 주세요.'
  else if (company.length > POSTING_TEXT_MAX)
    errors.company = `회사는 ${POSTING_TEXT_MAX}자 이하로 입력해 주세요.`
  if (form.jobRoleId === '' || Number(form.jobRoleId) <= 0) errors.jobRoleId = '직무를 골라 주세요.'
  if (!form.body.trim()) errors.body = '본문을 입력해 주세요.'
  const url = form.sourceUrl.trim()
  if (!url) errors.sourceUrl = '원문 링크를 입력해 주세요.'
  else if (!isHttpUrl(url)) errors.sourceUrl = '올바른 공고 원문 URL을 입력해 주세요.'
  else if (url.length > POSTING_URL_MAX)
    errors.sourceUrl = `원문 링크는 ${POSTING_URL_MAX}자 이하로 입력해 주세요.`
  if (!form.alwaysOpen && !form.expiresAt)
    errors.expiresAt = '마감일을 입력하거나 상시 채용을 선택해 주세요.'
  else if (!form.alwaysOpen && form.publishedAt && form.expiresAt < form.publishedAt)
    errors.expiresAt = '마감일은 게시일보다 빠를 수 없어요.'
  return errors
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname !== ''
  } catch {
    return false
  }
}

/** 평가용(EVAL) 공고는 AI 추출을 막는다(서버도 409 EVAL_POSTING_LOCKED). 비활성이면 이유 문구를, 아니면 빈 문자열을 돌려준다. */
export const EVAL_EXTRACT_REASON = '평가용 공고는 추출하지 않아요'
export function extractDisabledReason(evalSplit: string | null | undefined): string {
  return evalSplit === 'EVAL' ? EVAL_EXTRACT_REASON : ''
}
