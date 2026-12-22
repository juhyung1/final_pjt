import type { ProposalEvidence } from '@/types/experiment'

// S-12 제안 카드의 "근거 기록 2건 · 체크아웃 1건"(Figma). 종류별 개수를 세어 경험은 "기록", 체크아웃은 "체크아웃", 공고 문장은 "공고 문장"으로 쓴다.
const GROUP_LABELS: [string, string][] = [
  ['EXPERIENCE', '기록'],
  ['CHECKIN', '체크아웃'],
  ['POSTING', '공고 문장'],
]

export function proposalEvidenceSummary(evidence: ProposalEvidence[]): string {
  const parts = GROUP_LABELS.map(
    ([type, label]) => [label, evidence.filter((e) => e.sourceType === type).length] as const,
  )
    .filter(([, count]) => count > 0)
    .map(([label, count]) => `${label} ${count}건`)
  const known = GROUP_LABELS.map(([type]) => type)
  const other = evidence.filter((e) => !known.includes(e.sourceType)).length
  if (other > 0) parts.push(`기타 ${other}건`)
  return parts.join(' · ') || '기록 0건'
}
