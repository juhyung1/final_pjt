// 경험 기록 API (F1301~F1304) + 역량 선택지. 경로와 필드는 API 명세 초안 v1.3 2.2·2.4절을 따른다.
// 응답 필드 이름이 명세에 정해지지 않은 곳(역량 이름, 체크인 필드)은 normalize* 에서 한 번에 맞춘다.
import http from './http'

// 종류: ERD 초안 v1.3 experience.type 의 값 목록.
export const EXPERIENCE_TYPES = [
  { value: 'CLASS', label: '수업' },
  { value: 'ASSIGNMENT', label: '과제' },
  { value: 'PROJECT', label: '프로젝트' },
  { value: 'SELF', label: '자율 학습' },
]

// 역량 태그 수준: 1 도움 받아 · 2 독립
export const COMPETENCY_LEVELS = [
  { value: 1, label: '도움 받아' },
  { value: 2, label: '독립' },
]

// 체크인 경위: ERD 초안 v1.3 checkin.reason 의 값 목록. (S-08 에서 체크인을 읽어 보여 줄 때 쓴다)
export const CHECKIN_REASONS = [
  { value: 'VOLUNTEER', label: '스스로 하고 싶어서' },
  { value: 'ASSIGNED', label: '맡겨져서' },
  { value: 'REQUIRED', label: '꼭 해야 해서' },
  { value: 'OTHER', label: '그 밖의 이유' },
]

function labelOf(list, value) {
  return list.find((item) => item.value === value)?.label ?? String(value ?? '')
}

export const typeLabel = (value) => labelOf(EXPERIENCE_TYPES, value)
export const levelLabel = (value) => labelOf(COMPETENCY_LEVELS, value)
export const reasonLabel = (value) => labelOf(CHECKIN_REASONS, value)

/**
 * 작성·수정 요청 값을 서버 규칙대로 검사한다. 오류가 없으면 빈 배열.
 * 반환 모양은 서버의 fieldErrors 와 같다: [{ field, reason }]
 * 규칙: 날짜·종류·한 일 필수, 결과물 링크는 있으면 http(s) 주소, 역량 태그 1개 이상(중복 없음, 수준 1 또는 2).
 * @param {{doneDate: string, type: string, task: string, outputLink: string|null, competencies: Array<{competencyId: number, level: number|null}>}} payload
 */
export function validateExperience(payload) {
  const errors = []
  if (!payload.doneDate || !/^\d{4}-\d{2}-\d{2}$/.test(payload.doneDate)) {
    errors.push({ field: 'doneDate', reason: '날짜를 입력해 주세요.' })
  }
  if (!EXPERIENCE_TYPES.some((t) => t.value === payload.type)) {
    errors.push({ field: 'type', reason: '종류를 골라 주세요.' })
  }
  if (!payload.task || !payload.task.trim()) {
    errors.push({ field: 'task', reason: '한 일을 적어 주세요.' })
  }
  if (payload.outputLink && !/^https?:\/\/\S+$/i.test(payload.outputLink)) {
    errors.push({
      field: 'outputLink',
      reason: 'http:// 또는 https:// 로 시작하는 주소를 적어 주세요.',
    })
  }
  const tags = payload.competencies ?? []
  if (tags.length === 0) {
    errors.push({ field: 'competencies', reason: '역량 태그를 1개 이상 추가해 주세요.' })
  } else if (new Set(tags.map((t) => t.competencyId)).size !== tags.length) {
    errors.push({ field: 'competencies', reason: '같은 역량을 두 번 넣을 수 없어요.' })
  } else if (tags.some((t) => !COMPETENCY_LEVELS.some((l) => l.value === t.level))) {
    errors.push({ field: 'competencies', reason: '역량마다 수준을 골라 주세요.' })
  }
  return errors
}

function cleanParams(params = {}) {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined),
  )
}

// 역량 이름 필드가 명세에 없다. ERD 의 competency.display_name 을 기준으로 name 도 받아 준다.
function normalizeTag(tag) {
  return {
    competencyId: tag.competencyId ?? tag.id,
    name: tag.displayName ?? tag.name ?? '',
    level: tag.level ?? null,
  }
}

function normalizeExperience(item) {
  return {
    ...item,
    competencies: (item.competencies ?? []).map(normalizeTag),
    checkins: item.checkins ?? [],
  }
}

/** F1302 GET /experiences — 내 기록 페이지. { content, page, size, totalElements } */
export async function listExperiences(params) {
  const { data } = await http.get('/experiences', { params: cleanParams(params) })
  return { ...data, content: (data.content ?? []).map(normalizeExperience) }
}

/** F1302 GET /experiences/{id} — 기록 + 태그 + 체크인 */
export async function getExperience(id) {
  const { data } = await http.get(`/experiences/${id}`)
  return normalizeExperience(data)
}

/** F1301 POST /experiences → { id } */
export async function createExperience(payload) {
  const { data } = await http.post('/experiences', payload)
  return data
}

/** F1303 PATCH /experiences/{id} */
export async function updateExperience(id, payload) {
  const { data } = await http.patch(`/experiences/${id}`, payload)
  return data
}

/** F1304 DELETE /experiences/{id} (204) */
export async function deleteExperience(id) {
  await http.delete(`/experiences/${id}`)
}

/** GET /competencies?jobRoleId=&keyword= — 경험 태그·필터용 역량 목록. 배열 또는 페이지 응답을 모두 받는다. */
export async function listCompetencies(params) {
  const { data } = await http.get('/competencies', { params: cleanParams(params) })
  const rows = Array.isArray(data) ? data : (data.content ?? [])
  return rows.map((c) => ({ id: c.id, name: c.displayName ?? c.name ?? '' }))
}
