/**
 * 인쇄할 때 쪽 안에 찍는 머리글 줄의 시각(직무 희망 카드, S-28). 모양은 `2026.12.12 23:05`, 이 기기의 지금 시각, 24시간제다.
 * 시각은 화면을 연 때가 아니라 인쇄하는 순간이어야 하므로 `beforeprint` 때 DOM 에 바로 쓴다. Vue ref 를 바꾸면 화면 갱신이
 * 다음 틱에 일어나, 브라우저가 인쇄 미리보기를 그리는 시점보다 늦을 수 있다. 그래서 이 글자는 템플릿이 아니라 여기서만 쓴다.
 */
const pad = (n: number): string => String(n).padStart(2, '0')

/** `YYYY.MM.DD HH:mm`. 자정은 `00:05` 로 나온다(Intl 의 hour12: false 가 `24:05` 를 내는 환경을 피해 직접 만든다). */
export function formatPrintStamp(date: Date): string {
  const day = `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`
  return `${day} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** `<time>` 에 지금 시각을 동기로 쓴다. 없으면(카드가 안 그려진 상태) 아무것도 하지 않는다. */
export function stampPrintTime(
  el: Pick<HTMLTimeElement, 'textContent' | 'dateTime'> | null,
  now: Date = new Date(),
): void {
  if (!el) return
  el.textContent = formatPrintStamp(now)
  el.dateTime = now.toISOString()
}
