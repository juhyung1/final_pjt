import { reactive } from 'vue'

/**
 * 불러오지 못한 이미지 주소를 기억한다 (앱 전체에서 공유).
 * 공공데이터 이미지 주소가 원 사이트에서 404를 주는 경우가 있어, 실패하면 '사진 없음'과 같게 그린다.
 *   <img v-if="hasImage(url)" :src="url" @error="markBroken(url)" />
 *   <div v-else class="img-empty">🍽</div>
 */
const broken = reactive(new Set())

export function hasImage(url) {
  return !!url && !broken.has(url)
}

export function markBroken(url) {
  if (url) broken.add(url)
}
