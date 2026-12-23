/** 펼친 자리의 첫 입력칸으로 초점을 옮긴다. 접혀서 상자가 없으면 아무 일도 하지 않는다. */
export function focusFirstField(root: HTMLElement | null) {
  root?.querySelector<HTMLElement>('input:not([disabled]), textarea, select')?.focus()
}
