// D4 직무 비교의 순수 규칙: 직무 쌍 정렬, 주소(쿼리) 검사, Idempotency-Key, S-17 선택 규칙, 접수 단계 오류 분류.
// Vue·axios 를 불러오지 않아 노드 테스트로 확인한다. 서버(JobCompareRequests)도 두 id 를 작은 쪽이 a 가 되게 정렬한다.

/** 비교는 직무 정확히 두 개다. */
export const COMPARE_SIZE = 2

/** 직무 쌍. a 가 b 보다 작다. */
export interface JobPair {
  a: number
  b: number
}

/** S-17 에서 고른 직무. 검색으로 카드가 사라져도 이름을 보이려고 이름을 같이 든다. */
export interface SelectedJob {
  id: number
  name: string
}

/** 양의 정수 id 만 받는다("03"·"1e2"·"1.5"·음수·0 은 거절). */
function toRoleId(value: unknown): number | null {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0 ? value : null
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null
  const id = Number(value)
  return Number.isSafeInteger(id) ? id : null
}

/** 두 id 를 작은 쪽이 a 가 되게 정렬한다. 같거나 올바른 id 가 아니면 null. */
export function normalizePair(x: unknown, y: unknown): JobPair | null {
  const first = toRoleId(x)
  const second = toRoleId(y)
  if (first === null || second === null || first === second) return null
  return first < second ? { a: first, b: second } : { a: second, b: first }
}

export type QueryProblem = 'MISSING' | 'INVALID' | 'SAME'

export type ParsedCompareQuery = { ok: true; pair: JobPair } | { ok: false; reason: QueryProblem }

function isBlank(value: unknown): boolean {
  return value === undefined || value === null || value === ''
}

/**
 * S-39 주소 `?a=&b=` 를 읽는다. 둘 중 하나라도 비면 MISSING, 같은 직무면 SAME, 숫자가 아니거나(여러 번 적은 값 포함) 양의 정수가 아니면 INVALID.
 * a 가 b 보다 커도 받아서 작은 쪽을 a 로 정렬한다.
 */
export function parseCompareQuery(query: Record<string, unknown>): ParsedCompareQuery {
  const { a, b } = query
  if (isBlank(a) || isBlank(b)) return { ok: false, reason: 'MISSING' }
  const first = toRoleId(a)
  const second = toRoleId(b)
  if (first === null || second === null) return { ok: false, reason: 'INVALID' }
  if (first === second) return { ok: false, reason: 'SAME' }
  return { ok: true, pair: first < second ? { a: first, b: second } : { a: second, b: first } }
}

/** 주소가 이미 정렬된 모양(`a` 가 작은 id)이면 true. 아니면 화면이 정렬한 주소로 바꿔 준다. */
export function isCanonicalQuery(query: Record<string, unknown>, pair: JobPair): boolean {
  return query.a === String(pair.a) && query.b === String(pair.b)
}

export function compareQuery(pair: JobPair): { a: string; b: string } {
  return { a: String(pair.a), b: String(pair.b) }
}

/** S-39 로 가는 이동 대상. 직무 쌍이 올바르지 않으면 null. */
export function compareLocation(x: unknown, y: unknown) {
  const pair = normalizePair(x, y)
  return pair ? { name: 'JobCompare', query: compareQuery(pair) } : null
}

const QUERY_PROBLEM_MESSAGES: Record<QueryProblem, string> = {
  MISSING: '비교할 직무 두 개를 먼저 골라 주세요.',
  SAME: '서로 다른 직무 두 개를 골라 주세요.',
  INVALID: '직무 주소가 올바르지 않아요. 직무 목록에서 다시 골라 주세요.',
}

export function queryProblemMessage(reason: QueryProblem): string {
  return QUERY_PROBLEM_MESSAGES[reason]
}

/** POST /ai-jobs 본문에 합칠 값. feature 는 useAiJob.start 의 첫 인자로 따로 준다. */
export function comparePayload(pair: JobPair): { jobRoleIds: [number, number] } {
  return { jobRoleIds: [pair.a, pair.b] }
}

/** 처음 요청 키. 같은 직무 쌍이면 늘 같아서, 다시 들어와도 서버가 첫 작업을 돌려주고 한도를 다시 쓰지 않는다. */
export function firstRequestKey(pair: JobPair): string {
  return `job-compare-${pair.a}-${pair.b}`
}

/** "다시 받기" 키. 시각을 붙여 새 키로 보내면 새 작업이 생기고 오늘 한도를 1회 쓴다. */
export function freshRequestKey(pair: JobPair, now: number): string {
  return `${firstRequestKey(pair)}-${now}`
}

/** 요청 키를 처음 것으로 보낼지(false) 새로 만들지(true)에 맞춰 정한다. */
export function compareRequestKey(pair: JobPair, fresh: boolean, now: number): string {
  return fresh ? freshRequestKey(pair, now) : firstRequestKey(pair)
}

// --- S-17 선택 ---

/** 이미 고른 직무면 빼고, 아니면 더한다. 두 개를 이미 골랐으면 더하지 않는다(서버도 정확히 두 개만 받는다). */
export function toggleSelection(selected: readonly SelectedJob[], job: SelectedJob): SelectedJob[] {
  if (selected.some((s) => s.id === job.id)) return selected.filter((s) => s.id !== job.id)
  return selected.length >= COMPARE_SIZE ? [...selected] : [...selected, job]
}

/** 두 개를 이미 골랐을 때, 고르지 않은 카드의 체크박스는 잠근다. */
export function isSelectionLocked(selected: readonly SelectedJob[], id: number): boolean {
  return selected.length >= COMPARE_SIZE && !selected.some((s) => s.id === id)
}

export type CompareButtonState = 'LOGIN' | 'NEED_MORE' | 'READY'

/** "직무 비교" 버튼 상태. 비회원은 고른 개수와 상관없이 LOGIN(비활성 + "로그인하면 쓸 수 있어요"). */
export function compareButtonState(selectedCount: number, loggedIn: boolean): CompareButtonState {
  if (!loggedIn) return 'LOGIN'
  return selectedCount === COMPARE_SIZE ? 'READY' : 'NEED_MORE'
}

/** 직무 목록 위 한 줄 안내(처음 오는 사람도 비교 기능을 알아보게). */
export const COMPARE_INTRO = '직무 두 개를 골라 나란히 비교해 볼 수 있어요.'
/** 선택 방법 힌트: 어디를 눌러 고르는지. */
export const COMPARE_HOW = "직무 카드의 체크 칸을 눌러 두 개를 고르면 '직무 비교' 버튼이 켜져요."

/** 비교 버튼이 꺼진 이유(READY 면 없음). */
export function compareDisabledReason(state: CompareButtonState): string | undefined {
  if (state === 'LOGIN') return '로그인하면 쓸 수 있어요'
  if (state === 'NEED_MORE') return '직무를 두 개 골라야 켜져요'
  return undefined
}

/** 체크박스 읽기 라벨. 받침에 따라 달라지는 조사(을/를)를 쓰지 않도록 직무 이름을 뒤에 둔다. */
export function compareToggleLabel(name: string): string {
  return `직무 비교에 담기: ${name}`
}

// --- 접수 단계 오류 ---

/**
 * POST 접수 단계에서 서버가 되돌린 오류 중 "같은 요청을 다시 보내도 소용없는" 것(blocked)과 "새 키로 다시 보내면 되는" 것(rekey).
 * 그 밖의 오류(AI_RATE_LIMITED·AI_INVALID_OUTPUT·네트워크 등)는 null 이고 AiStatus 띠가 맡는다.
 */
export type RequestProblem = 'blocked' | 'rekey'

const BLOCKED_CODES: readonly string[] = [
  'JOB_COMPARE_INVALID',
  'JOB_ROLE_NOT_FOUND',
  'JOB_COMPARE_EVIDENCE_EMPTY',
]

export function requestProblem(error: { code: string } | null | undefined): RequestProblem | null {
  if (!error) return null
  if (BLOCKED_CODES.includes(error.code)) return 'blocked'
  return error.code === 'IDEMPOTENCY_KEY_REUSED' ? 'rekey' : null
}
