import { ref, watch, type Ref } from 'vue'
import type { ScrapTarget } from './types/view'

/**
 * 하트로 저장·취소한 마지막 결과. 하트는 카드·상세 여러 곳에 있고, 결과를 쓰는 곳
 * (저장·취소 안내 토스트 ScrapSavedToast, 왼쪽 "내 관심 공고" ScrapPreviewCard)은 따로 있어 한곳에 둔다.
 * 바뀔 때마다 새 객체라 같은 결과가 이어져도 watch 가 돈다.
 */
export interface ScrapSignal extends ScrapTarget {
  isSaved: boolean
  /** 저장하면서 마감일을 내 일정에 새로 넣었는지 */
  scheduleAdded: boolean
  /** 방금 한 저장·취소를 되돌린다. 되돌린 결과를 알릴 때는 없다. */
  undo?: () => void
}

export const scrapSignal = ref<ScrapSignal | null>(null)

/**
 * 받아 둔 목록의 scrapId 를 하트 결과에 맞춘다. 하트는 자기 상태를 카드 안에만 두므로, 목록을 다시 받지 않고
 * 카드만 다시 그리면(쪽 이동, 달력에 다녀오기) 예전 하트로 돌아간다.
 */
export function useScrapSync(
  kind: ScrapTarget['kind'],
  items: Ref<{ id: number; scrapId?: number | null }[]>,
) {
  watch(scrapSignal, (signal) => {
    if (signal?.kind !== kind) return
    const item = items.value.find((i) => i.id === signal.id)
    if (item) item.scrapId = signal.scrapId
  })
}
