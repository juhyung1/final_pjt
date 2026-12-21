// 멘토 신청 폼 검사(순수 함수). 서버(MentorApplicationDtos)와 같은 한도·문구를 쓴다.
// 서버가 마지막 검사를 하므로 여기서는 빈칸·길이만 미리 막는다.
import type { MentorApplicationForm, MyMentorApplication } from '@/types/mentor'

export const FIELD_MAX = 30
export const CAREER_MAX = 100
export const INTRO_MAX = 500

export interface MentorFormErrors {
  field?: string
  career?: string
  intro?: string
}

export function validateMentorForm(form: MentorApplicationForm): MentorFormErrors {
  const errors: MentorFormErrors = {}
  const field = form.field.trim()
  const career = form.career.trim()
  const intro = form.intro.trim()
  if (!field) errors.field = '분야를 적어 주세요.'
  else if (field.length > FIELD_MAX) errors.field = `분야는 ${FIELD_MAX}자까지 적을 수 있어요.`
  if (!career) errors.career = '경력을 한 줄로 적어 주세요.'
  else if (career.length > CAREER_MAX) errors.career = `경력은 ${CAREER_MAX}자까지 적을 수 있어요.`
  if (!intro) errors.intro = '소개를 적어 주세요.'
  else if (intro.length > INTRO_MAX) errors.intro = `소개는 ${INTRO_MAX}자까지 적을 수 있어요.`
  return errors
}

export const hasErrors = (errors: MentorFormErrors): boolean => Object.keys(errors).length > 0

/** 카드가 보여 줄 화면: 폼을 열지, 대기 중 안내를 보일지, 이미 멘토인지, 숨길지(운영자). */
export type MentorCardMode = 'hidden' | 'mentor' | 'pending' | 'form'

export function mentorCardMode(
  role: string | undefined,
  latest: Pick<MyMentorApplication, 'status'> | null,
): MentorCardMode {
  if (role === 'ADMIN' || !role) return 'hidden'
  if (role === 'MENTOR') return 'mentor'
  return latest?.status === 'PENDING' ? 'pending' : 'form'
}

/** 서버 오류 코드를 사람이 읽는 안내로. 모르는 코드는 서버 문구를 그대로 쓴다. */
export function mentorApplyErrorMessage(code: string, fallback: string): string {
  if (code === 'MENTOR_APPLICATION_PENDING')
    return '이미 검토 중인 신청이 있어요. 결과가 나오면 알림으로 알려 드려요.'
  if (code === 'MENTOR_APPLICATION_NOT_ALLOWED')
    return '이미 멘토이거나 운영자라서 신청할 수 없어요.'
  return fallback
}

const MENTOR_RESULT_TYPES = new Set(['MENTOR_APPLICATION_REJECTED', 'MENTOR_ASSIGNED', 'MENTOR_REVOKED'])

const MENTOR_ROLE_TYPES = new Set(['MENTOR_ASSIGNED', 'MENTOR_REVOKED'])

/** 처음 보는 승인·회수 알림이 있으면 로그인한 회원의 역할(role)이 바뀐 것이라 세션 정보를 다시 읽어야 한다. */
export function hasNewMentorRoleChange(
  items: readonly { id: number; type: string }[],
  knownIds: ReadonlySet<number>,
): boolean {
  return items.some((item) => MENTOR_ROLE_TYPES.has(item.type) && !knownIds.has(item.id))
}

/** 알림 목록에 처음 보는 멘토 신청 결과 알림(반려·승인·회수)이 생겼는지. 있으면 카드가 신청 내용을 다시 읽어야 한다. */
export function hasNewMentorResult(
  items: readonly { id: number; type: string }[],
  knownIds: ReadonlySet<number>,
): boolean {
  return items.some((item) => MENTOR_RESULT_TYPES.has(item.type) && !knownIds.has(item.id))
}
