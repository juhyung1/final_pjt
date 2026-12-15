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
export function textSkillJobKey(type: string, text: string): string {
  return `${type}\n${text.trim()}`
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
