/**
 * "이 실험을 경험으로 기록하기": 실험(과 회고)을 경험 기록 작성 화면(S-07)의 초안으로 바꾼다.
 * 주소에는 ?fromExperiment=<실험 id> 만 싣고, 내용은 작성 화면이 실험 API 로 읽어 와서 이 함수로 채운다.
 * 실험 이름은 제목 칸과 "한 일" 첫 줄에 들어간다(새 기록은 제목이 필수다).
 */
import type { Experiment } from '@/types/experiment'

/** 초안의 "한 일" 길이 제한. 서버는 길이 제한이 없어서 화면에서 정한 값이다(확인 필요). */
export const EXPERIENCE_TASK_MAX = 1000
/** 서버 outputLink 제한(@Size max 2048). */
export const EXPERIENCE_LINK_MAX = 2048

export interface ExperienceDraftFromExperiment {
  /** 제목 칸에 들어갈 실험 이름(글자 수 제한은 작성 폼이 맞춘다) */
  title: string
  /** "한 일" 칸에 들어갈 글 */
  task: string
  /** 결과물 링크. 회고에 http(s) 링크가 있을 때만 */
  outputLink: string
  /** 실험을 끝낸(회고를 저장한) 날 YYYY-MM-DD. 알 수 없으면 빈 문자열이고 이때는 날짜 칸을 그대로 둔다 */
  doneDate: string
  /** 실험의 직무. 체크아웃의 관련 직무 기본값과 역량 태그 영역에 넘긴다 */
  jobRoleId: number | null
}

type DraftSource = Pick<Experiment, 'task' | 'jobRoleId' | 'retrospective'>

/** 주소의 fromExperiment 를 읽는다. 양의 정수 문자열이 아니면 없는 것으로 본다(배열이면 첫 값). */
export function parseFromExperiment(value: unknown): number | null {
  const raw = Array.isArray(value) ? value[0] : value
  if (typeof raw !== 'string' || !/^[1-9]\d{0,14}$/.test(raw)) return null
  return Number(raw)
}

const isHttpLink = (value: string) =>
  /^https?:\/\/\S+$/i.test(value) && value.length <= EXPERIENCE_LINK_MAX

const pad = (n: number) => String(n).padStart(2, '0')
const dateText = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/**
 * 회고를 저장한 시각(= 실험을 끝낸 때)을 브라우저 로컬 날짜로 바꾼다.
 * 시각을 못 읽거나 오늘보다 뒤면(시계 차이) 빈 문자열이라 경험 날짜는 오늘로 남는다.
 */
export function experimentDoneDate(
  createdAt: string | null | undefined,
  today: Date = new Date(),
): string {
  if (!createdAt) return ''
  const done = new Date(createdAt)
  if (Number.isNaN(done.getTime())) return ''
  const text = dateText(done)
  return text > dateText(today) ? '' : text
}

/**
 * 실험 + 회고 → 경험 초안. 없는 값은 건너뛰고, "한 일"은 EXPERIENCE_TASK_MAX 자로 자른다.
 * 첫 줄은 항상 실험 이름이라 길이를 넘으면 뒤(회고 쪽)가 잘린다.
 */
export function experimentToExperienceDraft(source: DraftSource): ExperienceDraftFromExperiment {
  const lines: string[] = []
  const task = source.task.trim()
  if (task) lines.push(`실험: ${task}`)
  const retro = source.retrospective
  const actual = retro?.actual.trim()
  if (actual) lines.push(`한 일: ${actual}`)
  const difficulty = retro?.difficulty?.trim()
  if (difficulty) lines.push(`어려웠던 점: ${difficulty}`)

  const links = [retro?.outputLink ?? '', ...(retro?.outputLinks ?? [])]
  const outputLink = links.map((l) => l.trim()).find(isHttpLink) ?? ''

  return {
    title: task,
    task: lines.join('\n').slice(0, EXPERIENCE_TASK_MAX).trim(),
    outputLink,
    doneDate: experimentDoneDate(retro?.createdAt),
    jobRoleId: source.jobRoleId ?? null,
  }
}

/** "이 실험을 경험으로 기록하기" 버튼이 가는 곳. 주소에는 fromExperiment 하나만 싣는다. */
export function experienceFromExperimentLink(experimentId: number | string) {
  return { name: 'ExperienceNew', query: { fromExperiment: String(experimentId) } }
}
