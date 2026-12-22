// 챌린지 API (F1312·F1313, API 명세 2.11). 응답 모양은 백엔드 ChallengeDtos 를 따른다(types/challenge.ts).
// 이미지 주소(imageUrl)는 /api/challenges/images/... 라 baseURL 없이 그대로 <img src> 에 쓴다.
import http from './http'
import { readBlobErrorBody } from '@/utils/blobErrorBody'
import type { Option } from '@/types/common'
import type {
  ActivityType,
  ChallengeForm,
  ChallengePeriod,
  ImageDraftRequest,
  RawChallengeDetail,
  RawChallengeSummary,
  RawProgress,
} from '@/types/challenge'

// 기간 상태: 오늘(Asia/Seoul) 기준. 서버가 계산해서 준다.
export const PERIODS: Option<ChallengePeriod>[] = [
  { value: 'ONGOING', label: '진행 중' },
  { value: 'UPCOMING', label: '시작 전' },
  { value: 'ENDED', label: '끝남' },
]

export function periodLabel(value: string | null | undefined): string {
  return PERIODS.find((p) => p.value === value)?.label ?? String(value ?? '')
}

// 이미지 제한 (F1312). 서버도 같은 기준으로 다시 검사한다.
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024

/** 고른 이미지 검사. 문제가 없으면 빈 문자열. */
export function imageError(file: File | null | undefined): string {
  if (!file) return ''
  if (!IMAGE_TYPES.includes(file.type)) return '이미지는 jpg·png·webp 만 올릴 수 있어요.'
  if (file.size > IMAGE_MAX_BYTES) return '이미지는 5MB 이하로 올려 주세요.'
  return ''
}

/** GET /challenges — 진행 중 → 시작 전 → 끝남 순. joined·achieved 는 내 참여 기준. */
export async function listChallenges(): Promise<RawChallengeSummary[]> {
  const { data } = await http.get<RawChallengeSummary[] | null>('/challenges')
  return data ?? []
}

/** GET /challenges/{id} — participation 은 참여 중일 때만 (progress·certifications). */
export async function getChallenge(id: number | string): Promise<RawChallengeDetail> {
  const { data } = await http.get<RawChallengeDetail>(`/challenges/${id}`)
  return data
}

/** POST /challenges (ADMIN, multipart). image 는 선택. */
export async function createChallenge(form: ChallengeForm): Promise<RawChallengeDetail> {
  const body = new FormData()
  for (const key of [
    'title',
    'description',
    'jobRoleId',
    'startDate',
    'endDate',
    'targetCount',
  ] as const) {
    const value = form[key]
    if (value !== '' && value !== null && value !== undefined) body.append(key, String(value))
  }
  if (form.image) body.append('image', form.image)
  const { data } = await http.post<RawChallengeDetail>('/challenges', body)
  return data
}

/**
 * POST /challenges/image-drafts (ADMIN) — 제목·설명·직무를 보고 AI 가 그린 이미지.
 * 서버에 저장되지 않으므로 받은 파일을 등록(createChallenge)의 image 로 보낸다. 오류는 화면이 직접 보여 준다.
 */
export async function generateImageDraft(input: ImageDraftRequest): Promise<Blob> {
  try {
    const { data } = await http.post<Blob>('/challenges/image-drafts', input, {
      responseType: 'blob',
      skipErrorToast: true,
    })
    return data
  } catch (error) {
    throw await readBlobErrorBody(error)
  }
}

/** DELETE /challenges/{id} (ADMIN) — 소프트 삭제 */
export async function deleteChallenge(id: number): Promise<void> {
  await http.delete(`/challenges/${id}`)
}

/** POST /challenges/{id}/participation — 상세를 돌려준다. */
export async function joinChallenge(id: number | string): Promise<RawChallengeDetail> {
  const { data } = await http.post<RawChallengeDetail>(`/challenges/${id}/participation`)
  return data
}

/** DELETE /challenges/{id}/participation */
export async function leaveChallenge(id: number | string): Promise<void> {
  await http.delete(`/challenges/${id}/participation`)
}

/** POST /challenges/{id}/certifications — 달성도 { achieved, targetCount, rate } 를 돌려준다. */
export async function certifyChallenge(
  id: number | string,
  activityType: ActivityType,
  activityId: number,
): Promise<RawProgress> {
  const { data } = await http.post<RawProgress>(`/challenges/${id}/certifications`, {
    activityType,
    activityId,
  })
  return data
}

/** DELETE /challenges/{id}/certifications?activityType=&activityId= (DELETE 는 본문 대신 쿼리) */
export async function uncertifyChallenge(
  id: number | string,
  activityType: string,
  activityId: number,
): Promise<void> {
  await http.delete(`/challenges/${id}/certifications`, { params: { activityType, activityId } })
}
