// 공고 API (JL03·JL04): 등록 공고 검색·상세, 실시간 공공기관 공고, 기술 검색, 스크랩 저장.
// 경로와 요청 필드는 API 명세 초안 v1.3 2.8절을 따른다.
// 응답 필드는 백엔드 DTO 를 따른다: 등록 공고(PostingDtos), 실시간 공고(LivePostingResponse·LivePostingItem),
// 기술(SkillResponse), 스크랩(ScrapController.Scrap), 공백 분석(PostingGapResponse). 타입은 types/posting.ts 에 있고,
// 필드 이름을 맞추는 곳은 normalize* 에 모아 둔다.
import http from './http'
import { cleanParams, REPEAT_ARRAY_PARAMS } from '../utils/cleanParams'
import { normalizeScrap } from './scraps'
import type { FieldError, PageResponse } from '@/types/api'
import type { Option } from '@/types/common'
import type {
  CareerCondition,
  Gap,
  GapItem,
  LivePosting,
  LivePostingDetail,
  LivePostingList,
  Posting,
  PostingListParams,
  PostingSortOption,
  RawGap,
  RawGapItem,
  RawLivePosting,
  RawLivePostingDetail,
  RawLivePostingResponse,
  RawPosting,
  RawRequirement,
  RawScrap,
  RawSkill,
  Requirement,
  RequirementType,
  Scrap,
  ScrapCreateRequest,
  ScrapInput,
  Skill,
} from '@/types/posting'

// 경력 조건: ERD 초안 v1.3 job_posting.career_condition 의 값 목록.
export const CAREER_CONDITIONS: Option<CareerCondition>[] = [
  { value: 'NEWCOMER', label: '신입' },
  { value: 'EXPERIENCED', label: '경력' },
  { value: 'ANY', label: '경력 무관' },
]

// 요구 종류: ERD 초안 v1.3 posting_requirement.requirement_type 의 값 목록.
export const REQUIREMENT_TYPES: Option<RequirementType>[] = [
  { value: 'REQUIRED', label: '필수' },
  { value: 'PREFERRED', label: '우대' },
  { value: 'UNSPECIFIED', label: '구분 없음' },
]

// 정렬: API 명세 2.8절 sort 값. recommended 는 로그인한 회원만 쓴다.
export const POSTING_SORTS: PostingSortOption[] = [
  { value: 'deadline', label: '마감 임박순' },
  { value: 'latest', label: '최신순' },
  { value: 'recommended', label: '추천순', memberOnly: true },
]

// 실시간 탭의 추천 키워드. 출처(고정 문구인지)가 정해지지 않아(설계서 확인 필요 15번) 고정 문구로 둔다.
export const LIVE_KEYWORDS: string[] = ['개발', '데이터', '보안', '시스템', '클라우드']

const labelOf = (list: Option<string>[], value: string | null | undefined): string =>
  list.find((item) => item.value === value)?.label ?? ''

export const careerLabel = (value: string | null | undefined): string =>
  labelOf(CAREER_CONDITIONS, value)
export const requirementTypeLabel = (value: string | null | undefined): string =>
  labelOf(REQUIREMENT_TYPES, value) || '구분 없음'

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

/** 브라우저의 로컬 날짜를 YYYY-MM-DD 로 만든다. 마감 계산의 기준 "오늘"이다. */
export function todayText(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/**
 * 마감일(YYYY-MM-DD)까지 남은 날짜. 마감일이 없으면 null(상시 채용), 지났으면 음수.
 * 두 날짜를 UTC 자정으로 맞춰 빼서 시간대·일광절약시간 영향을 받지 않는다.
 */
export function daysLeft(
  endDate: string | null | undefined,
  today: string = todayText(),
): number | null {
  if (typeof endDate !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(endDate)) return null
  const toDay = (text: string): number => {
    const [y, m, d] = text.slice(0, 10).split('-').map(Number)
    return Date.UTC(y, m - 1, d) / 86400000
  }
  return toDay(endDate) - toDay(today)
}

/** 마감 표시: 상시 채용 · D-n · D-day · 마감됨 */
export function deadlineText(endDate: string | null | undefined, today?: string): string {
  const left = daysLeft(endDate, today)
  if (left === null) return '상시 채용'
  if (left < 0) return '마감됨'
  return left === 0 ? 'D-day' : `D-${left}`
}

/** 외부 원문 링크는 http(s) 주소일 때만 링크로 연다(javascript: 같은 주소 차단). 아니면 빈 문자열. */
export function safeUrl(value: unknown): string {
  return typeof value === 'string' && /^https?:\/\//i.test(value) ? value : ''
}

// 요구 역량 한 줄(백엔드 RequirementItem): { id, skillId|null, skillName|null, competencyId, competencyName, requirementType, quote }.
// 기술로 적힌 요구는 skillName 이 있고, 역량만 있는 요구는 skillName 이 null 이라 competencyName 을 보여 준다.
function normalizeRequirement(item: RawRequirement, index: number): Requirement {
  return {
    id: item.id ?? index,
    name: item.skillName ?? item.competencyName ?? item.name ?? '',
    skillName: item.skillName ?? '',
    competencyName: item.competencyName ?? '',
    skillId: item.skillId ?? null,
    competencyId: item.competencyId ?? null,
    requirementType: item.requirementType ?? 'UNSPECIFIED',
    quote: item.quote ?? '',
  }
}

function normalizePosting(item: RawPosting): Posting {
  return {
    id: item.id,
    title: item.title ?? '',
    company: item.company ?? '',
    jobRoleId: item.jobRoleId ?? null,
    jobRoleName: item.jobRoleName ?? '',
    careerCondition: item.careerCondition ?? item.career ?? 'ANY',
    sourceUrl: item.sourceUrl ?? '',
    publishedAt: item.publishedAt ?? null,
    expiresAt: item.expiresAt ?? null,
    // 서버가 정한 마감 여부(서울 기준). 날짜 계산보다 이 값을 먼저 믿는다. 값이 없을 때만 null 로 두고 날짜로 계산한다.
    expired: typeof item.expired === 'boolean' ? item.expired : null,
    // 공고 본문. 상세에만 온다.
    body: item.body ?? '',
    aiSummary: item.aiSummary?.trim() ? item.aiSummary : null,
    requirements: (item.requirements ?? []).map(normalizeRequirement),
    // 추천순에서만 온다(0~1). 요구 역량이 없는 공고는 null 이라 보여 주지 않는다.
    matchRate: typeof item.matchRate === 'number' ? item.matchRate : null,
    // 내가 관심 공고로 저장했는지. 서버가 true 를 줄 때만 true(비회원·옛 응답은 false).
    scrapped: item.scrapped === true,
    // 저장한 관심 공고의 id(상세에만). 취소할 때 DELETE /scraps/{id} 에 쓴다.
    scrapId: typeof item.scrapId === 'number' ? item.scrapId : null,
  }
}

/**
 * GET /postings — 등록 공고 검색. 응답은 { content, page, size, totalElements }.
 * recommended 정렬과 gapOnly 는 로그인이 필요하다. 호출하는 쪽이 비회원이면 보내지 않는다.
 */
export async function listPostings(params: PostingListParams): Promise<PageResponse<Posting>> {
  const { data } = await http.get<PageResponse<RawPosting>>('/postings', {
    params: cleanParams(params),
    paramsSerializer: REPEAT_ARRAY_PARAMS,
  })
  const content = (data.content ?? []).map(normalizePosting)
  return { ...data, content, totalElements: data.totalElements ?? content.length }
}

/** GET /postings/{id} — 상세 + 승인된 요구 역량·인용 문장 */
export async function getPosting(id: number | string): Promise<Posting> {
  const { data } = await http.get<RawPosting>(`/postings/${id}`)
  return normalizePosting(data)
}

function normalizeLiveItem(item: RawLivePosting): LivePosting {
  return {
    id: item.id,
    title: item.title ?? '',
    institution: item.institution ?? '',
    hireTypes: item.hireTypes ?? [],
    recruitType: item.recruitType ?? '',
    regions: item.regions ?? [],
    startDate: item.startDate ?? null,
    endDate: item.endDate ?? null,
    sourceUrl: item.sourceUrl ?? '',
    scrapped: item.scrapped === true,
  }
}

function normalizeLiveDetail(item: RawLivePostingDetail): LivePostingDetail {
  return {
    ...normalizeLiveItem(item),
    qualification: item.qualification ?? '',
    preference: item.preference ?? '',
    preferenceCondition: item.preferenceCondition ?? '',
    process: item.process ?? '',
    disqualification: item.disqualification ?? '',
    education: item.education ?? '',
    headcount: typeof item.headcount === 'number' ? item.headcount : null,
    fields: item.fields ?? [],
    substitute: item.substitute === true,
    scrapId: typeof item.scrapId === 'number' ? item.scrapId : null,
    fromSavedCopy: item.fromSavedCopy === true,
    fetchedAt: item.fetchedAt ?? null,
    stale: item.stale === true,
  }
}

/**
 * GET /postings/live/{id} — 실시간 공공기관 공고 상세. 목록에서 빠진 공고는 저장한 회원에게만 저장 때의 사본(fromSavedCopy)을 준다.
 * 없으면 404(LIVE_POSTING_NOT_FOUND), 받은 적이 없고 사본도 없으면 503(LIVE_POSTINGS_UNAVAILABLE).
 */
export async function getLivePosting(id: number | string): Promise<LivePostingDetail> {
  const { data } = await http.get<RawLivePostingDetail>(`/postings/live/${id}`)
  return normalizeLiveDetail(data)
}

/**
 * GET /postings/live?keyword= — 공공기관 실시간 공고(마감 임박순, 10분 캐시).
 * stale 이 true 면 외부 호출이 실패해서 마지막 성공 데이터를 준 것이다. 받은 적이 없으면 503(LIVE_POSTINGS_UNAVAILABLE).
 */
export async function listLivePostings(keyword: string): Promise<LivePostingList> {
  const { data } = await http.get<RawLivePostingResponse>('/postings/live', {
    params: cleanParams({ keyword }),
  })
  return {
    content: (data.content ?? []).map(normalizeLiveItem),
    fetchedAt: data.fetchedAt ?? null,
    stale: data.stale === true,
  }
}

/**
 * GET /users/me — 내 관심 직무 id 목록(jobRoleIds). 추천순 안내 문구에만 쓴다. 로그인 전용.
 * 안내용이라 401 이어도 로그인 화면으로 보내지 않는다.
 * @returns {Promise<number[]>}
 */
export async function getMyInterestRoleIds(): Promise<number[]> {
  const { data } = await http.get<{ jobRoleIds?: unknown }>('/users/me', { skipAuthRedirect: true })
  return Array.isArray(data.jobRoleIds)
    ? data.jobRoleIds.filter((id): id is number => typeof id === 'number')
    : []
}

/**
 * GET /skills?keyword= — 기술 검색(이름·별칭에 keyword 가 들어 있는 것, 이름순 최대 50개). 공고 검색처럼 비회원도 쓴다.
 * 응답은 { content: [{ id, name, competencyId, competencyName }], page, size, totalElements }. 배열로 와도 받는다.
 */
export async function searchSkills(keyword: string): Promise<Skill[]> {
  const { data } = await http.get<RawSkill[] | { content?: RawSkill[] }>('/skills', {
    params: cleanParams({ keyword }),
  })
  const rows = Array.isArray(data) ? data : (data.content ?? [])
  return rows.map((s) => ({
    id: s.id,
    name: s.name ?? '',
    competencyId: s.competencyId ?? null,
    competencyName: s.competencyName ?? '',
  }))
}

// 스크랩 저장 이유 선택지(2026-12-02 결정, 화면 설계서 확인 필요 16번): 선택지 + 기타 직접 입력.
// 서버에는 고른 문구(또는 기타에 쓴 글)를 reason 글자로 그대로 보낸다(백엔드는 50자 글자, 값 목록은 검사하지 않는다).
// 첫 선택지는 지원 현황의 상태 "지원 예정"(PLANNED)과 헷갈려 2026-12-12 에 "나중에 지원할 후보"로 바꿨다.
// 예전에 "지원 예정"으로 저장한 스크랩은 서버에 그 글자 그대로 있고, 수정 창에서는 "기타"에 적힌 글로 보인다(값은 그대로).
export const SCRAP_REASON_OPTIONS: string[] = ['나중에 지원할 후보', '요구 역량 참고', '회사·직무 관심']

// 스크랩 입력 길이 제한. 백엔드 요청 검사와 같다(reason 필수 50자, note 500자).
export const SCRAP_REASON_MAX = 50
export const SCRAP_NOTE_MAX = 500

/** 스크랩 입력을 검사한다. 오류가 없으면 빈 배열. 반환 모양은 서버의 fieldErrors 와 같다: [{ field, reason }] */
export function validateScrap(payload: ScrapInput): FieldError[] {
  const errors: FieldError[] = []
  const reason = (payload.reason ?? '').trim()
  if (!reason) errors.push({ field: 'reason', reason: '저장 이유를 고르거나 기타에 적어 주세요.' })
  else if (reason.length > SCRAP_REASON_MAX) {
    errors.push({
      field: 'reason',
      reason: `저장 이유는 ${SCRAP_REASON_MAX}자까지 적을 수 있어요.`,
    })
  }
  if ((payload.note ?? '').length > SCRAP_NOTE_MAX) {
    errors.push({ field: 'note', reason: `메모는 ${SCRAP_NOTE_MAX}자까지 적을 수 있어요.` })
  }
  return errors
}

/** POST /scraps — 관심 공고 저장(201). 본문 { postingId, reason, note? }. 이미 저장했으면 409(SCRAP_ALREADY_EXISTS), 없는 공고는 404. 회원 전용. */
export async function createScrap(payload: ScrapCreateRequest): Promise<Scrap> {
  const { data } = await http.post<RawScrap>('/scraps', payload)
  return normalizeScrap(data)
}

// 경험 공백 분석(JL06) 응답의 역량 한 줄. 백엔드 PostingGapResponse 를 따른다(모양 가정은 여기에 모은다).
function normalizeGapItem(item: RawGapItem): GapItem {
  return {
    competencyId: item.competencyId,
    name: item.competencyName ?? item.name ?? '',
    postingCount: Number(item.postingCount) || 0,
    requiredPostingCount: Number(item.requiredPostingCount) || 0,
    // 퍼센트 숫자(예: 66.7). 값이 없으면 null 이라 화면에서 "비율"을 숨긴다.
    ratio: typeof item.ratio === 'number' ? item.ratio : null,
    // evidenced 에서는 최근 경험이 먼저다. gaps 에서는 빈 배열이다.
    experienceIds: item.experienceIds ?? [],
  }
}

function normalizeGap(data: RawGap): Gap {
  return {
    jobRoleId: data.jobRoleId,
    jobRoleName: data.jobRoleName ?? '',
    // 확정된 요구 역량이 1개 이상인 직무 공고 수(마감 포함). 등록 공고 수보다 작을 수 있다.
    postingCount: Number(data.postingCount) || 0,
    hasExperience: data.hasExperience === true,
    gaps: (data.gaps ?? []).map(normalizeGapItem),
    evidenced: (data.evidenced ?? []).map(normalizeGapItem),
  }
}

/** 비율(퍼센트 숫자)을 글자로. 끝의 .0 은 뗀다: 80 → "80%", 66.7 → "66.7%". 값이 없으면 빈 문자열. */
export function ratioText(ratio: number | null | undefined): string {
  if (typeof ratio !== 'number' || Number.isNaN(ratio)) return ''
  return `${Number(ratio.toFixed(1))}%`
}

/**
 * GET /postings/gap?jobRoleId= — 직무 공고(마감 포함)의 요구 역량 중 내 기록에 근거가 없는 것(gaps)과 있는 것(evidenced). 회원 전용.
 * 비회원 401, jobRoleId 오류 400, 없는 직무 404(JOB_ROLE_NOT_FOUND).
 */
export async function getGap(jobRoleId: number | string): Promise<Gap> {
  const { data } = await http.get<RawGap>('/postings/gap', { params: { jobRoleId } })
  return normalizeGap(data)
}
