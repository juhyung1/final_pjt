/** 제목을 쓸 수 있는 최대 글자 수(입력칸 maxlength 와 검사에 같이 쓴다). */
export const EXPERIENCE_TITLE_MAX = 100

interface TitleSource {
  title?: string | null
  task: string
}

/**
 * 목록·상세 제목으로 보여 줄 글. 제목(title)을 적었으면 그것을, 아직 서버가 제목을 주지 않았거나 비어 있으면
 * 한 일(task)의 첫 줄로 대신한다. 그래서 서버가 title 을 무시해도 화면이 비지 않는다.
 */
export function experienceTitle(source: TitleSource): string {
  const title = source.title?.trim()
  if (title) return title
  return source.task.trim().split('\n')[0] ?? ''
}
