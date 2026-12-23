// 직무 상세 "나와 맞는 정도"·"경력 분포"의 순수 규칙. Vue·axios 를 불러오지 않아 노드 테스트로 확인한다.
import type { Analysis } from '@/types/analysis'
import type { Experience } from '@/types/experience'
import type { JobRoleCompetency } from '@/types/jobRole'

export interface CompetencyFit {
  competencyId: number
  name: string
  /** 이 역량을 붙인 내 경험(받은 순서 그대로, 최신이 먼저) */
  experiences: Experience[]
}

/** 직무 핵심 역량마다 그 역량을 붙인 내 경험을 묶는다. 번호가 없는 역량은 견줄 수 없어 뺀다. */
export function competencyFits(
  core: JobRoleCompetency[],
  experiences: Experience[],
): CompetencyFit[] {
  return core.flatMap((item) => {
    const id = item.competencyId
    if (typeof id !== 'number') return []
    return [
      {
        competencyId: id,
        name: item.name,
        experiences: experiences.filter((e) => e.competencies.some((c) => c.competencyId === id)),
      },
    ]
  })
}

export interface RoleScore {
  /** 최근 분석의 경험 점수. 분석 전이거나 근거가 부족하거나 못 믿게 된 분석이면 null */
  score: number | null
  /** 분석 뒤에 기록이 바뀌었거나 지워져 다시 분석해야 하는가 */
  needsRerun: boolean
}

/**
 * 최근 분석에서 이 직무의 점수. 근거로 쓴 기록이 지워진 분석(INVALIDATED)의 점수는 지금 기록과 맞지 않아 보이지 않고,
 * 기록이 바뀌기만 한 분석(STALE)은 점수를 보이되 다시 분석하라고 알린다.
 */
export function roleScore(
  analysis: Pick<Analysis, 'status' | 'scores'> | null,
  jobRoleId: number,
): RoleScore {
  if (!analysis) return { score: null, needsRerun: false }
  if (analysis.status === 'INVALIDATED') return { score: null, needsRerun: true }
  const score = analysis.scores.find((s) => s.jobRoleId === jobRoleId)?.experienceScore ?? null
  return { score, needsRerun: analysis.status === 'STALE' }
}

export interface CareerShares {
  newcomer: number
  experienced: number
  any: number
}

/**
 * 공고 목록 API 의 건수 세 개로 경력 조건별 건수를 만든다. 서버의 NEWCOMER·EXPERIENCED 조건은 "무관"(ANY) 공고도 함께 세므로
 * 전체에서 빼서 나눈다: 신입만 = 전체 - 경력 건수, 경력만 = 전체 - 신입 건수, 무관 = 나머지.
 */
export function careerShares(
  total: number,
  newcomerOrAny: number,
  experiencedOrAny: number,
): CareerShares {
  const newcomer = Math.max(0, total - experiencedOrAny)
  const experienced = Math.max(0, total - newcomerOrAny)
  return { newcomer, experienced, any: Math.max(0, total - newcomer - experienced) }
}
