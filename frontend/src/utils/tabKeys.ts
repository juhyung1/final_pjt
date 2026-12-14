/** 탭 키보드 이동: 좌우 화살표는 순환, Home/End 는 처음·끝. 해당 없는 키는 null. */
export function nextTabIndex(key: string, current: number, count: number): number | null {
  if (count <= 0) return null
  if (key === 'ArrowRight') return (current + 1) % count
  if (key === 'ArrowLeft') return (current - 1 + count) % count
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  return null
}

/** 지금 화면에서 보이는 탭만 남긴다. 넓은 화면(lg)에서는 mobileOnly 탭이 숨겨져 키보드 이동 대상이 아니다. */
export function navigableTabs<T extends { mobileOnly?: boolean }>(tabs: T[], isDesktop: boolean): T[] {
  return isDesktop ? tabs.filter((t) => !t.mobileOnly) : tabs
}

/** 화면에 보이는 탭만 선택 상태가 될 수 있다. 넓은 화면(lg)에서 숨은 'manage' 선택은 'body' 로 바꿔 보여 준다(도우미는 사이드에 이미 보인다). */
export function visibleSelection(tab: string, isDesktop: boolean): string {
  return isDesktop && tab === 'manage' ? 'body' : tab
}

/** 알림(?aiJobId=)으로 들어오면 좁은 화면은 AI 결과가 있는 'manage' 탭, 넓은 화면과 알림 없음은 'body' 탭을 연다. */
export function initialPostingTab(aiJobId: string, isDesktop = false): 'manage' | 'body' {
  return aiJobId && !isDesktop ? 'manage' : 'body'
}
