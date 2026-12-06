import { cn } from '@/utils/cn'

/** 입력칸이 가리킬 설명 요소 id 들(오류 문구, 도움말). 둘 다 없으면 undefined. */
export function describedByIds(id: string, error: string, hint: string): string | undefined {
  const ids: string[] = []
  if (error) ids.push(`${id}-error`)
  if (hint) ids.push(`${id}-hint`)
  return ids.join(' ') || undefined
}

/**
 * 최종 화면 프레임의 입력칸(BaseInput·BaseSelect·BaseTextarea 자리): 안쪽 여백 14×11, 모서리 9, 테두리 line 1px,
 * 글자 NanumSquare 14, 안내 글자는 ink-muted. 컴포넌트 세트(모서리 8·글자 16)와 다르다(인벤토리 4절).
 * 오류면 테두리를 danger-600 으로 바꾼다.
 */
export function controlClass(hasError: boolean): string {
  return cn(
    'w-full min-w-0 rounded-control border bg-surface px-3.5 py-2.75 font-body text-sm text-ink',
    'placeholder:text-ink-muted disabled:bg-neutral-100 disabled:text-text-muted',
    hasError ? 'border-danger-600' : 'border-line',
  )
}
