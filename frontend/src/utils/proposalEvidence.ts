import type { ProposalEvidence } from '@/types/experiment'

/** 근거 목록의 한 줄. 같은 경험(또는 공고)에서 나온 근거 여러 건을 하나로 합친 것이다. */
export interface ProposalSource {
  key: string
  experienceId: number | null
  postingId: number | null
  title: string
  /** 근거 종류 이름(중복 없음). 예: ['경험', '체크아웃'] */
  labels: string[]
}

/** 접었을 때 보이는 근거 줄 수 */
export const SOURCES_SHOWN = 2

// 근거 종류는 백엔드가 AI 작업 입력에서 채운다(모델이 쓴 글이 아니다): 경험(EXP-)·체크아웃(CHK-)·공고 요구 문장(REQ-).
const LABELS: Record<string, string> = { EXPERIENCE: '경험', CHECKIN: '체크아웃', POSTING: '공고' }

function sourceKey(item: ProposalEvidence): string {
  if (item.experienceId !== null) return `experience-${item.experienceId}`
  if (item.postingId !== null) return `posting-${item.postingId}`
  return item.key
}

/** 근거를 경험·공고마다 한 줄로 합친다. 순서는 처음 나온 순서 그대로다. */
export function groupProposalEvidence(evidence: ProposalEvidence[]): ProposalSource[] {
  const groups = new Map<string, ProposalSource>()
  for (const item of evidence) {
    const key = sourceKey(item)
    const group = groups.get(key) ?? {
      key,
      experienceId: item.experienceId,
      postingId: item.postingId,
      title: '',
      labels: [],
    }
    group.title ||= item.title
    const label = LABELS[item.sourceType]
    if (label && !group.labels.includes(label)) group.labels.push(label)
    groups.set(key, group)
  }
  return [...groups.values()]
}

/** 제안의 첫 번째 근거 경험 id. 경험 근거가 없으면 null. */
export const firstExperienceId = (evidence: ProposalEvidence[]): number | null =>
  evidence.find((item) => item.experienceId !== null)?.experienceId ?? null
