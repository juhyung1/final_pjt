/** 제목을 쓸 수 있는 최대 글자 수(입력칸 maxlength 와 검사에 같이 쓴다). */
export const EXPERIENCE_TITLE_MAX = 100
/** 한 일 글자 수. 서버(ExperienceService.MAX_TASK)와 같다. */
export const EXPERIENCE_TASK_MAX = 5000

interface TitleSource {
  title?: string | null
  task: string
}

/**
 * 목록·상세 제목으로 보여 줄 글. 제목(title)을 적었으면 그것을, 제목이 비어 있으면
 * 한 일(task)의 첫 줄로 대신한다.
 */
export function experienceTitle(source: TitleSource): string {
  const title = source.title?.trim()
  if (title) return title
  return source.task.trim().split('\n')[0] ?? ''
}

/** 제목 칸에 넣을 글. 화면에 보이는 제목과 같고 칸의 최대 글자 수에서 자른다. */
export function experienceTitleInput(source: TitleSource): string {
  return experienceTitle(source).slice(0, EXPERIENCE_TITLE_MAX).trim()
}
