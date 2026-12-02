// 공고 API (JL03·JL04): 등록 공고 검색·상세, 실시간 공공기관 공고, 기술 검색, 스크랩 저장.
// 경로와 요청 필드는 API 명세 초안 v1.3 2.8절을 따른다.
// 실시간 공고(/postings/live)는 백엔드 DTO(LivePostingResponse·LivePostingItem)를 그대로 따른다.
// 등록 공고·기술·스크랩은 백엔드에 아직 없어서 응답 필드를 가정했다. 가정은 normalize* 에 모아 둔다.
import http from './http'

// 경력 조건: ERD 초안 v1.3 job_posting.career_condition 의 값 목록.
export const CAREER_CONDITIONS = [
  { value: 'NEWCOMER', label: '신입' },
  { value: 'EXPERIENCED', label: '경력' },
  { value: 'ANY', label: '경력 무관' },
]

// 요구 종류: ERD 초안 v1.3 posting_requirement.requirement_type 의 값 목록.
export const REQUIREMENT_TYPES = [
  { value: 'REQUIRED', label: '필수' },
  { value: 'PREFERRED', label: '우대' },
  { value: 'UNSPECIFIED', label: '구분 없음' },
]

// 정렬: API 명세 2.8절 sort 값. recommended 는 로그인한 회원만 쓴다.
export const POSTING_SORTS = [
  { value: 'deadline', label: '마감 임박순' },
  { value: 'latest', label: '최신순' },
  { value: 'recommended', label: '추천순', memberOnly: true },
]

// 실시간 탭의 추천 키워드. 출처(고정 문구인지)가 정해지지 않아(설계서 확인 필요 15번) 고정 문구로 둔다.
export const LIVE_KEYWORDS = ['개발', '데이터', '보안', '시스템', '클라우드']

const labelOf = (list, value) => list.find((item) => item.value === value)?.label ?? ''

export const careerLabel = (value) => labelOf(CAREER_CONDITIONS, value)
export const requirementTypeLabel = (value) => labelOf(REQUIREMENT_TYPES, value) || '구분 없음'

function cleanParams(params = {}) {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined),
  )
}

function pad(n) {
  return String(n).padStart(2, '0')
}

/** 브라우저의 로컬 날짜를 YYYY-MM-DD 로 만든다. 마감 계산의 기준 "오늘"이다. */
export function todayText(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/**
 * 마감일(YYYY-MM-DD)까지 남은 날짜. 마감일이 없으면 null(상시 채용), 지났으면 음수.
 * 두 날짜를 UTC 자정으로 맞춰 빼서 시간대·일광절약시간 영향을 받지 않는다.
 */
export function daysLeft(endDate, today = todayText()) {
  if (typeof endDate !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(endDate)) return null
  const toDay = (text) => {
    const [y, m, d] = text.slice(0, 10).split('-').map(Number)
    return Date.UTC(y, m - 1, d) / 86400000
  }
  return toDay(endDate) - toDay(today)
}

/** 마감 표시: 상시 채용 · D-n · D-day · 마감됨 */
export function deadlineText(endDate, today) {
  const left = daysLeft(endDate, today)
  if (left === null) return '상시 채용'
  if (left < 0) return '마감됨'
  return left === 0 ? 'D-day' : `D-${left}`
}

/** 외부 원문 링크는 http(s) 주소일 때만 링크로 연다(javascript: 같은 주소 차단). 아니면 빈 문자열. */
export function safeUrl(value) {
  return typeof value === 'string' && /^https?:\/\//i.test(value) ? value : ''
}

// 요구 역량 한 줄. 명세에는 "승인된 요구 역량·인용 문장"만 있다. ERD 의 posting_requirement 를 기준으로 한다.
// 기술(skill)과 역량(competency) 중 이름이 있는 쪽을 보여 준다.
function normalizeRequirement(item, index) {
  return {
    id: item.id ?? index,
    name: item.skillName ?? item.competencyName ?? item.name ?? '',
    skillId: item.skillId ?? null,
    competencyId: item.competencyId ?? null,
    requirementType: item.requirementType ?? 'UNSPECIFIED',
    quote: item.quote ?? '',
  }
}

function normalizePosting(item) {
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
    requirements: (item.requirements ?? []).map(normalizeRequirement),
    // 추천순에서만 온다(0~1). 요구 역량이 없는 공고는 null 이라 보여 주지 않는다.
    matchRate: typeof item.matchRate === 'number' ? item.matchRate : null,
  }
}

/**
 * GET /postings — 등록 공고 검색. 응답은 { content, page, size, totalElements }.
 * recommended 정렬과 gapOnly 는 로그인이 필요하다. 호출하는 쪽이 비회원이면 보내지 않는다.
 * @param {{jobRoleId?: string, keyword?: string, skillId?: string, requirementType?: string, career?: string, gapOnly?: boolean, includeExpired?: boolean, sort?: string, page?: number, size?: number}} params
 */
export async function listPostings(params) {
  const { data } = await http.get('/postings', { params: cleanParams(params) })
  const content = (data.content ?? []).map(normalizePosting)
  return { ...data, content, totalElements: data.totalElements ?? content.length }
}

/** GET /postings/{id} — 상세 + 승인된 요구 역량·인용 문장 */
export async function getPosting(id) {
  const { data } = await http.get(`/postings/${id}`)
  return normalizePosting(data)
}

function normalizeLiveItem(item) {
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
  }
}

/**
 * GET /postings/live?keyword= — 공공기관 실시간 공고(마감 임박순, 10분 캐시).
 * stale 이 true 면 외부 호출이 실패해서 마지막 성공 데이터를 준 것이다. 받은 적이 없으면 503(LIVE_POSTINGS_UNAVAILABLE).
 * @returns {Promise<{ content: Array, fetchedAt: string|null, stale: boolean }>}
 */
export async function listLivePostings(keyword) {
  const { data } = await http.get('/postings/live', { params: cleanParams({ keyword }) })
  return {
    content: (data.content ?? []).map(normalizeLiveItem),
    fetchedAt: data.fetchedAt ?? null,
    stale: data.stale === true,
  }
}

/**
 * GET /skills?keyword= — 기술 검색(별칭 포함). 백엔드에 아직 없다. 배열 또는 페이지 응답을 모두 받는다.
 * @returns {Promise<Array<{ id: number, name: string }>>}
 */
export async function searchSkills(keyword) {
  const { data } = await http.get('/skills', { params: cleanParams({ keyword }) })
  const rows = Array.isArray(data) ? data : (data.content ?? [])
  return rows.map((s) => ({ id: s.id, name: s.name ?? s.displayName ?? '' }))
}

// 스크랩 저장 이유 선택지(2026-12-02 결정, 화면 설계서 확인 필요 16번): 선택지 + 기타 직접 입력.
// 서버에는 고른 문구(또는 기타에 쓴 글)를 reason 글자로 그대로 보낸다(백엔드는 50자 글자).
export const SCRAP_REASON_OPTIONS = ['지원 예정', '요구 역량 참고', '회사·직무 관심']

// 스크랩 입력 길이 제한. 명세에 없어 임시로 정했다(저장 이유는 짧은 문장, 메모는 여러 줄).
export const SCRAP_REASON_MAX = 50
export const SCRAP_NOTE_MAX = 500

/** 스크랩 입력을 검사한다. 오류가 없으면 빈 배열. 반환 모양은 서버의 fieldErrors 와 같다: [{ field, reason }] */
export function validateScrap(payload) {
  const errors = []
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

/** POST /scraps — 관심 공고 저장(201). 이미 저장했으면 409. 회원 전용. */
export async function createScrap(payload) {
  const { data } = await http.post('/scraps', payload)
  return data
}
