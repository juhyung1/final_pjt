import { ref, watch, type Ref } from 'vue'
import type { ScrapTarget } from './types/view'

/**
 * 책갈피로 저장·취소한 마지막 결과(취소했으면 scrapId 가 null). 책갈피는 카드·상세 여러 곳에 있고, 결과를 쓰는 곳
 * (받아 둔 목록, 왼쪽 "내 관심 공고" ScrapPreviewCard)은 따로 있어 한곳에 둔다.
 * 바뀔 때마다 새 객체라 같은 결과가 이어져도 watch 가 돈다.
 */
export const scrapSignal = ref<ScrapTarget | null>(null)

/**
 * 받아 둔 목록의 scrapId 를 책갈피 결과에 맞춘다. 책갈피는 자기 상태를 카드 안에만 두므로, 목록을 다시 받지 않고
 * 카드만 다시 그리면(쪽 이동, 달력에 다녀오기) 예전 책갈피로 돌아간다.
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
