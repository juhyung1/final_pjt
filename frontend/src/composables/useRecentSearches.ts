import { ref } from 'vue'
import { addRecent, parseRecent, removeRecent } from '@/utils/recentSearches'

// 최근 검색어를 localStorage 에 화면(scope)마다 따로 기억한다. 저장소를 못 쓰면(사생활 보호 창 등) 이번 방문 동안만 메모리에 둔다.
const KEY_PREFIX = 'fitroute:recent-search:'

export function useRecentSearches(scope: () => string) {
  const key = () => `${KEY_PREFIX}${scope()}`
  const terms = ref<string[]>([])

  function load() {
    try {
      terms.value = parseRecent(localStorage.getItem(key()))
    } catch {
      // 못 읽으면 지금 메모리 값을 그대로 쓴다
    }
  }
  function save() {
    try {
      localStorage.setItem(key(), JSON.stringify(terms.value))
    } catch {
      // 저장하지 못해도 이번 방문에서는 보인다
    }
  }

  function add(term: string) {
    terms.value = addRecent(terms.value, term)
    save()
  }
  function remove(term: string) {
    terms.value = removeRecent(terms.value, term)
    save()
  }
  function clear() {
    terms.value = []
    save()
  }

  load()
  return { terms, add, remove, clear, load }
}
