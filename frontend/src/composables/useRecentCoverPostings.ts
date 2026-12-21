import { ref } from 'vue'
import { addCoverPosting, parseCoverPostings, type CoverPostingRef } from '@/utils/coverPostings'

// 자소서 화면에서 연 공고를 localStorage 에 계정별로 기억한다. 지원 현황·관심 공고에 없는 공고도 선택칸에서 사라지지 않게 한다.
// 저장소를 못 쓰면(사생활 보호 창 등) 이번 방문 동안만 메모리에 둔다.
const KEY_PREFIX = 'fitroute:cover-postings:'

export function useRecentCoverPostings(scope: () => string) {
  const key = () => `${KEY_PREFIX}${scope()}`
  const postings = ref<CoverPostingRef[]>([])

  function load() {
    try {
      postings.value = parseCoverPostings(localStorage.getItem(key()))
    } catch {
      // 못 읽으면 지금 메모리 값을 그대로 쓴다
    }
  }
  function remember(entry: CoverPostingRef) {
    postings.value = addCoverPosting(postings.value, entry)
    try {
      localStorage.setItem(key(), JSON.stringify(postings.value))
    } catch {
      // 저장하지 못해도 이번 방문에서는 보인다
    }
  }

  load()
  return { postings, remember, load }
}
