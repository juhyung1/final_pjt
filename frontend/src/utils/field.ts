import { cn } from '@/utils/cn'

/** 입력칸이 가리킬 설명 요소 id 들(오류 문구, 도움말). 둘 다 없으면 undefined. */
export function describedByIds(id: string, error: string, hint: string): string | undefined {
  const ids: string[] = []
  if (error) ids.push(`${id}-error`)
  if (hint) ids.push(`${id}-hint`)
  return ids.join(' ') || undefined
}

/**
 * 입력칸(BaseInput·BaseSelect·BaseTextarea 자리): Figma 컴포넌트 세트 값. 안쪽 여백 12×8, 모서리 8, 테두리 border-strong 1px,
 * 글자 16(줄 24 + 위아래 7 + 테두리 2 = 높이 40, 버튼 md 와 같다). 최종 화면 프레임에는 모서리 9·여백 14×11·글자 14 로 다시 그린 칸도 있었지만 값이 다르면 세트를 따른다는 결정에 따라
 * 세트 값으로 통일했다. 오류면 테두리를 danger-600 으로 바꾼다.
 */
export function controlClass(hasError: boolean): string {
  return cn(
    'w-full min-w-0 rounded-md border bg-surface px-3 py-1.75 font-body text-control text-text transition-colors duration-fast ease-out-soft',
    'placeholder:text-text-muted disabled:bg-neutral-100 disabled:text-text-muted',
    hasError ? 'border-danger-600' : 'border-border-strong',
  )
}
