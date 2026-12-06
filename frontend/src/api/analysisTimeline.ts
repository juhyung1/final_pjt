// 직무 하나의 "전후 비교 타임라인"(JL10 확장, S-16 카드)을 만드는 순수 함수 모음.
// GET /analyses(분석 이력)와 GET /experiments(실험 목록)를 읽은 값으로 점 목록을 만든다. 서버·화면·axios 를 모른다.
// 그래서 node 테스트(frontend/tests)가 그대로 불러 쓴다. 문구(라벨)는 화면이 api/analyses.ts 로 붙인다.
// 설계: docs/ares-0410/decisions/2026-12-03-JL10-확장-타임라인-설계.md (2026-12-03 결정 A)
// node 테스트가 `.ts` 를 그대로 불러 쓴다(Node 의 타입 지우기). 그래서 enum 같은 타입 전용 문법과, 타입이 아닌 값 import 는 쓰지 않는다.
import type {
  PageResult,
  Timeline,
  TimelineAnalysis,
  TimelineAxis,
  TimelineScoreInput,
  TimelineInput,
  TimelineMarker,
  TimelinePoint,
  TimelineSegmentPoint,
} from '@/types/analysis'

// 한 번에 보이는 점 개수(최근 12개).
export const VISIBLE_POINTS = 12
// 분석 이력을 읽는 페이지 크기(서버 최대 50)와 읽을 페이지 수 상한. 상한을 넘으면 오래된 분석은 빠지고 안내한다.
export const HISTORY_PAGE_SIZE = 50
export const HISTORY_MAX_PAGES = 4

const AXES: TimelineAxis[] = ['experience', 'preference']

// createdAt 은 시간대 없는 LocalDateTime 문자열이다. 소수 초 자릿수가 달라도 같은 길이로 맞춰서 글자 순서가 시간 순서가 되게 한다.
function timeKey(text: string | null | undefined): string {
  if (typeof text !== 'string' || text === '') return ''
  const [base, fraction = ''] = text.replace(' ', 'T').split('.')
  return `${base}.${fraction.padEnd(9, '0')}`
}

// 가로축 기준 날짜(분석 기간의 끝). 기간이 없으면 만든 날짜로 대신한다.
function axisDate(analysis: TimelineAnalysis): string {
  return analysis.periodEnd || (analysis.createdAt ? analysis.createdAt.slice(0, 10) : '')
}

function compareAnalyses(a: TimelineAnalysis, b: TimelineAnalysis): number {
  const byDate = axisDate(a).localeCompare(axisDate(b))
  if (byDate !== 0) return byDate
  const byCreated = timeKey(a.createdAt).localeCompare(timeKey(b.createdAt))
  return byCreated !== 0 ? byCreated : a.id - b.id
}

const toNumberOrNull = (value: unknown): number | null =>
  value === null || value === undefined || Number.isNaN(Number(value)) ? null : Number(value)

/**
 * 직무 하나의 타임라인.
 * - 가로축은 분석을 만든 시각이 아니라 분석 기간의 끝(periodEnd)이다. 직접 분석은 지난 기간을 나중에 만들 수 있어서다.
 *   같은 날이면 만든 시각, 그래도 같으면 id 순서.
 * - 이 직무가 없는 분석은 뺀다. INVALIDATED(근거가 지워짐)는 표에 남기되 선(line=false)에는 넣지 않는다.
 *   STALE(그 뒤 기록이 바뀜)은 선에 남기고 상태만 단다.
 * - 최근 limit 개만 보인다. 더 오래된 개수는 hiddenCount 다.
 * - 실험 표시: 이 직무 실험의 beforeSnapshotId → START, afterSnapshotId → COMPLETE. 이력에 없는 분석 id 는 뺀다.
 */
export function buildTimeline({
  analyses,
  experiments = [],
  jobRoleId,
  currentExperimentId = null,
  limit = VISIBLE_POINTS,
}: TimelineInput): Timeline {
  const roleId = Number(jobRoleId)
  const currentId = currentExperimentId === null ? null : Number(currentExperimentId)

  const rows: { analysis: TimelineAnalysis; score: TimelineScoreInput }[] = []
  for (const analysis of analyses ?? []) {
    const score = (analysis.scores ?? []).find((s) => Number(s.jobRoleId) === roleId)
    if (!score) continue
    rows.push({ analysis, score })
  }
  rows.sort((a, b) => compareAnalyses(a.analysis, b.analysis))

  // 분석 id → 이 직무 실험의 표시. 같은 분석에 여러 실험이 걸릴 수 있다.
  const markersByAnalysis = new Map<number, TimelineMarker[]>()
  const addMarker = (analysisId: number | null | undefined, marker: TimelineMarker) => {
    if (analysisId === null || analysisId === undefined) return
    const list = markersByAnalysis.get(analysisId) ?? []
    list.push(marker)
    markersByAnalysis.set(analysisId, list)
  }
  for (const experiment of experiments) {
    if (Number(experiment.jobRoleId) !== roleId) continue
    const base = {
      experimentId: experiment.id,
      task: experiment.task ?? '',
      current: currentId !== null && experiment.id === currentId,
    }
    addMarker(experiment.beforeSnapshotId, { ...base, kind: 'START' })
    addMarker(experiment.afterSnapshotId, { ...base, kind: 'COMPLETE' })
  }

  const shown = rows.slice(Math.max(0, rows.length - limit))
  const points: TimelinePoint[] = shown.map(({ analysis, score }) => {
    const status = analysis.status ?? 'CURRENT'
    return {
      analysisId: analysis.id,
      status,
      createdAt: analysis.createdAt ?? null,
      periodStart: analysis.periodStart ?? null,
      periodEnd: analysis.periodEnd ?? null,
      experience: toNumberOrNull(score.experienceScore),
      preference: toNumberOrNull(score.preferenceScore),
      holdReason: score.holdReason ?? null,
      // 선과 그래프 점에 쓰는가. 근거가 지워진 분석은 쓰지 않는다.
      line: status !== 'INVALIDATED',
      markers: (markersByAnalysis.get(analysis.id) ?? []).slice(),
    }
  })

  const plotted = points.filter(
    (p) => p.line && (p.experience !== null || p.preference !== null),
  ).length
  const periodKeys = new Set(points.map((p) => `${p.periodStart ?? ''}~${p.periodEnd ?? ''}`))

  return {
    points,
    hiddenCount: rows.length - shown.length,
    // 그래프에 점이 찍히는 분석 수. 2 미만이면 선이 안 그려진다.
    plotted,
    // 보이는 점들의 분석 기간이 서로 다른가(다르면 점수를 단순히 견주기 어렵다는 안내를 단다).
    periodsDiffer: periodKeys.size > 1,
  }
}

/**
 * 한 축의 선 조각. 값이 없거나 선에서 빠진 점에서 끊는다(끊긴 점 사이를 이어 그리지 않는다).
 * 조각마다 { index, value } 목록이고, index 는 points 안의 자리(가로 위치)다. 한 점짜리 조각은 점만 찍힌다.
 */
export function lineSegments(
  points: TimelinePoint[],
  axis: TimelineAxis,
): TimelineSegmentPoint[][] {
  if (!AXES.includes(axis)) throw new Error(`알 수 없는 축: ${axis}`)
  const segments: TimelineSegmentPoint[][] = []
  let current: TimelineSegmentPoint[] = []
  points.forEach((point, index) => {
    const value = point[axis]
    if (point.line && value !== null) {
      current.push({ index, value })
    } else if (current.length) {
      segments.push(current)
      current = []
    }
  })
  if (current.length) segments.push(current)
  return segments
}

/**
 * 여러 쪽으로 나뉜 목록을 상한까지 읽는다. fetchPage(page) 는 { content, totalElements } 를 돌려준다.
 * 다 읽었으면 truncated=false, 상한(maxPages)에서 멈췄는데 더 있으면 truncated=true.
 * 쪽을 읽다 실패하면 그대로 던진다(일부만 보여 주지 않는다).
 */
export async function readAllPages<T>(
  fetchPage: (page: number) => Promise<PageResult<T>>,
  { maxPages = HISTORY_MAX_PAGES }: { maxPages?: number } = {},
): Promise<{ items: T[]; truncated: boolean }> {
  const items: T[] = []
  for (let page = 0; page < maxPages; page += 1) {
    const result = await fetchPage(page)
    const content = result?.content ?? []
    items.push(...content)
    const totalElements = result?.totalElements
    const total =
      typeof totalElements === 'number' && Number.isFinite(totalElements) ? totalElements : null
    // 빈 쪽이거나 총 개수만큼 모았으면 끝. 총 개수를 모르면 빈 쪽이 나올 때까지 읽는다.
    if (content.length === 0 || (total !== null && items.length >= total)) {
      return { items, truncated: false }
    }
  }
  return { items, truncated: true }
}
