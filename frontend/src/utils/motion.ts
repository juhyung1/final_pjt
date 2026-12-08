/** 사용자가 OS 설정에서 "동작 줄이기"를 켰는지. 켰으면 부드러운 스크롤 대신 바로 이동한다. */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/** window.scrollTo 의 behavior 값. 동작 줄이기면 auto(즉시), 아니면 smooth. */
export function scrollBehaviorValue(): ScrollBehavior {
  return prefersReducedMotion() ? 'auto' : 'smooth'
}
