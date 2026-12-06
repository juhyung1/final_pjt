import { cn } from '@/utils/cn'

/** 입력칸이 가리킬 설명 요소 id 들(오류 문구, 도움말). 둘 다 없으면 undefined. */
export function describedByIds(id: string, error: string, hint: string): string | undefined {
  const ids: string[] = []
  if (error) ids.push(`${id}-error`)
  if (hint) ids.push(`${id}-hint`)
  return ids.join(' ') || undefined
}

/**
 * Figma "폼 / 입력 칸"(BaseInput·BaseSelect·BaseTextarea): 안쪽 여백 12×8, 모서리 8, 테두리 border-strong 1px,
 * 글자 16px(S-Core Dream), 안내 글자는 text-muted. 오류면 테두리를 danger-600 으로 바꾼다.
 */
export function controlClass(hasError: boolean): string {
  return cn(
    'w-full min-w-0 rounded-md border bg-surface px-3 py-2 font-component text-md text-text',
    'placeholder:text-text-muted disabled:bg-neutral-100 disabled:text-text-muted',
    hasError ? 'border-danger-600' : 'border-border-strong',
  )
}
