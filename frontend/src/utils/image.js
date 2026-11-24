import { reactive } from 'vue'

/**
 * 사진 주소 처리 (앱 전체에서 공유). 화면에서는 보통 CoverImage 컴포넌트를 쓴다.
 *   <img v-if="hasImage(url)" :src="url" @error="markBroken(url)" />
 *   <div v-else class="cover-mark">{{ coverMark(name) }}</div>
 */
const broken = reactive(new Set())

// 원 사이트가 사진 대신 오류 페이지(HTTP 500 HTML)를 돌려주는 주소 — 요청하지 않고 처음부터 '사진 없음'으로 본다.
// 2026-11-24 확인: 공공데이터 레시피 618·재료 123개 사진이 모두 이 주소였고 전부 실패.
// 목록마다 실패할 요청 20여 개를 보내고, 실패할 때까지 빈 상자가 보이던 것을 없앤다.
const DEAD_IMAGE_PATTERNS = ['nics.go.kr/food/bsFileDownload.do']

export function hasImage(url) {
  return !!url && !broken.has(url) && !DEAD_IMAGE_PATTERNS.some((p) => url.includes(p))
}

export function markBroken(url) {
  if (url) broken.add(url)
}

/** 표지 글자: 앞의 [예시] 같은 말머리를 빼고 첫 글자 */
export function coverMark(name) {
  const s = (name ?? '').replace(/^\s*(\[[^\]]*\]\s*)+/, '').trim()
  return Array.from(s)[0] ?? ''
}
