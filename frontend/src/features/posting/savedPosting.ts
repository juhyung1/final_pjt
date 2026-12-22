// 관심 공고 한 건은 등록 공고(postingId)이거나 실시간 공공기관 공고(livePostingId)다. 두 종류의 저장 id 는 겹칠 수 있다.
// node 테스트가 직접 읽으므로 타입 import 만 쓴다.

export interface SavedPostingRef {
  postingId?: number | null
  livePostingId?: number | null
}

/** 관심 공고를 누르면 갈 화면. */
export function savedPostingRoute(item: SavedPostingRef) {
  return item.livePostingId
    ? { name: 'LivePostingDetail', params: { id: String(item.livePostingId) } }
    : { name: 'PostingDetail', params: { id: String(item.postingId) } }
}

/** 목록의 key. 종류가 다르면 저장 id 가 같아도 다른 key 다. */
export function savedPostingKey(item: SavedPostingRef & { id: number }): string {
  return item.livePostingId ? `live-${item.id}` : `posting-${item.id}`
}
