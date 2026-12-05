import { cn } from '@/utils/cn'

/** 입력칸이 가리킬 설명 요소 id 들(오류 문구, 도움말). 둘 다 없으면 undefined. */
export function describedByIds(id: string, error: string, hint: string): string | undefined {
  const ids: string[] = []
  if (error) ids.push(`${id}-error`)
  if (hint) ids.push(`${id}-hint`)
  return ids.join(' ') || undefined
}

/** Figma 입력칸: 안쪽 여백 14×11, 모서리 9px, 테두리 line, 글자 14px. 오류면 테두리를 danger 로 바꾼다. */
export function controlClass(hasError: boolean): string {
  return cn(
    'w-full min-w-0 rounded-control border bg-white px-3.5 py-2.75 text-body-sm text-ink',
    'placeholder:text-ink-muted',
    hasError ? 'border-danger-ink' : 'border-line',
  )
}
