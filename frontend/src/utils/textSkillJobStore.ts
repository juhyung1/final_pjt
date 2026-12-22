// 저장 전(새 기록) 글로 받는 AI 역량 추천 작업을 새로고침 뒤에도 이어 기다리게 하는 규칙(순수 함수).
// 저장된 기록은 주소 ?aiJobId= 로 이어 가지만, 새 기록 화면은 글이 주소에 없어서 "작업 id + 보낸 글"을 sessionStorage 에 남긴다.
// 글(종류·본문)이 바뀌었으면 다른 요청이라 복원하지 않는다.

export const TEXT_SKILL_JOB_KEY = 'jobslab.textSkillJob'

export interface TextSkillJobMemo {
  jobId: number
  key: string
}

export interface MemoStorage {
  getItem(k: string): string | null
  setItem(k: string, v: string): void
  removeItem(k: string): void
}

/** 같은 글인지 가르는 키. 서버로 보내는 값(종류·다듬은 본문)과 같은 기준이다. */
export function textSkillJobKey(type: string, text: string, userId: number | null = null): string {
  // (Codex PR #655 P2) 계정이 바뀌면 같은 글이어도 다른 키가 되게 사용자 id 를 앞에 넣는다.
  return `${userId ?? ''}\n${type}\n${text.trim()}`
}

export function saveTextSkillJob(storage: MemoStorage, jobId: number, key: string): void {
  try {
    storage.setItem(TEXT_SKILL_JOB_KEY, JSON.stringify({ jobId, key }))
  } catch {
    // 저장이 막혀도(용량·사생활 보호) 추천 자체는 그대로 동작한다.
  }
}

/** 남겨 둔 작업. 없거나 깨졌거나 글이 바뀌었으면(key 불일치) null. */
export function loadTextSkillJob(storage: MemoStorage, key: string): number | null {
  try {
    const raw = storage.getItem(TEXT_SKILL_JOB_KEY)
    if (!raw) return null
    const memo = JSON.parse(raw) as Partial<TextSkillJobMemo>
    if (typeof memo.jobId !== 'number' || memo.key !== key) return null
    return memo.jobId
  } catch {
    return null
  }
}

export function clearTextSkillJob(storage: MemoStorage): void {
  try {
    storage.removeItem(TEXT_SKILL_JOB_KEY)
  } catch {
    // 지우지 못해도 다음 복원에서 404·키 불일치로 정리된다.
  }
}

// ---- 끝난 결과 유지 ----
// 저장 전 추천은 서버에 저장되지 않아, 결과를 본 뒤 새로고침하면 사라진다. 그래서 성공한 결과(칩 목록과 ✓·✕ 상태)를
// 같은 글 키와 함께 sessionStorage 에 남긴다. 개인정보를 줄이려고 글 본문은 저장하지 않고 짧은 해시만 남긴다.
export const TEXT_SKILL_RESULT_KEY = 'jobslab.textSkillResult'

export interface TextSkillResultItem {
  id: number
  competency: { id: number; name: string }
  level: number
  reason: string
  state: 'suggested' | 'confirmed' | 'excluded'
}

/** 글 키를 짧은 해시(FNV-1a 32비트)로 줄인다. 같은 글인지 가르는 용도라 되돌릴 수 없어도 된다. */
export function textKeyHash(key: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16)
}

export function saveTextSkillResult(
  storage: MemoStorage,
  key: string,
  items: TextSkillResultItem[],
): void {
  try {
    // reason 이 null 이면 빈 문자열로 맞춰 저장한다(서버가 사유 없이 보낸 추천도 복원되게).
    const safe = items.map((i) => ({ ...i, reason: i.reason ?? '' }))
    storage.setItem(TEXT_SKILL_RESULT_KEY, JSON.stringify({ hash: textKeyHash(key), items: safe }))
  } catch {
    // 용량·사생활 보호로 막혀도 화면의 결과는 그대로 쓴다.
  }
}

function isResultItem(v: unknown): v is TextSkillResultItem {
  const i = v as Partial<TextSkillResultItem> | null
  const c = i?.competency
  return (
    !!i &&
    typeof i.id === 'number' &&
    !!c &&
    typeof c.id === 'number' &&
    typeof c.name === 'string' &&
    typeof i.level === 'number' &&
    (typeof i.reason === 'string' || i.reason === null) && // 서버가 reason 을 비워 보낸 추천도 유효하다
    (i.state === 'suggested' || i.state === 'confirmed' || i.state === 'excluded')
  )
}

/** 남겨 둔 결과. 없거나 깨졌거나 글이 바뀌었으면(해시 불일치) null. */
export function loadTextSkillResult(
  storage: MemoStorage,
  key: string,
): TextSkillResultItem[] | null {
  try {
    const raw = storage.getItem(TEXT_SKILL_RESULT_KEY)
    if (!raw) return null
    const memo = JSON.parse(raw) as { hash?: unknown; items?: unknown }
    if (memo.hash !== textKeyHash(key) || !Array.isArray(memo.items)) return null
    if (!memo.items.every(isResultItem)) return null
    return (memo.items as TextSkillResultItem[]).map((i) => ({ ...i, reason: i.reason ?? '' }))
  } catch {
    return null
  }
}

/**
 * 복원한 "확정" 칩을 폼 태그에 맞춘다. 칩은 바로 저장되지만 폼 임시저장은 500ms 뒤라, 확정 직후 새로고침하면 태그 없이 칩만
 * 확정으로 남는다. 폼에 태그가 없으면 다시 고를 수 있게 "추천" 상태로 돌린다.
 */
export function reconcileConfirmed(
  items: TextSkillResultItem[],
  isSelected: (competencyId: number) => boolean,
): TextSkillResultItem[] {
  return items.map((i) =>
    i.state === 'confirmed' && !isSelected(i.competency.id) ? { ...i, state: 'suggested' } : i,
  )
}

export function clearTextSkillResult(storage: MemoStorage): void {
  try {
    storage.removeItem(TEXT_SKILL_RESULT_KEY)
  } catch {
    // 지우지 못해도 글이 바뀌면 해시가 달라 복원되지 않는다.
  }
}
