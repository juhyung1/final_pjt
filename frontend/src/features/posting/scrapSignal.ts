import { ref } from 'vue'

/**
 * 하트로 저장·취소한 마지막 결과. 하트는 카드·상세 여러 곳에 있고, 결과를 쓰는 곳
 * (저장·취소 안내 토스트 ScrapSavedToast, 왼쪽 "내 관심 공고" ScrapPreviewCard)은 따로 있어 한곳에 둔다.
 * 바뀔 때마다 새 객체라 같은 결과가 이어져도 watch 가 돈다.
 */
export interface ScrapSignal {
  isSaved: boolean
  /** 저장하면서 마감일을 내 일정에 새로 넣었는지 */
  scheduleAdded: boolean
}

export const scrapSignal = ref<ScrapSignal | null>(null)
