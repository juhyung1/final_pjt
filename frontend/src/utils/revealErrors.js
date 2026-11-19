import { nextTick, watch } from 'vue'

/**
 * 폼 위쪽 오류 상자(.error-box)가 생기면 그 자리로 스크롤한다.
 * 저장 버튼은 폼 맨 아래라, 오류가 화면 밖에 떠서 아무 반응이 없는 것처럼 보이던 문제를 막는다.
 */
export function useRevealErrors(errors) {
  watch(errors, async (list) => {
    if (!list?.length) return
    await nextTick()
    const box = document.querySelector('.error-box')
    if (!box) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    box.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' })
  })
}

/** 칸별 오류를 쓰는 폼: 오류 표시가 그려진 뒤 첫 잘못된 칸으로 커서를 옮긴다(화면도 따라간다). */
export async function focusFirstInvalid() {
  await nextTick()
  document.querySelector('[aria-invalid="true"]')?.focus()
}
