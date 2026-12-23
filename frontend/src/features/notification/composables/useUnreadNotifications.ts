import { ref, watch } from 'vue'
import type { Ref } from 'vue'
import { toApiError } from '@/api/http'
import { fetchNotifications } from '@/api/notifications'
import type { NotificationItem } from '../types/notification'

// 서버가 받는 가장 큰 쪽(1~50). 읽으면 목록에서 빠져 쪽 경계가 밀리므로, 더 볼 때도 처음부터 다시 읽는다.
const PAGE_SIZE = 50

/**
 * 알림 화면의 "안 읽음" 탭. 벨과 같이 쓰는 목록(useNotifications)은 최신순 전체라 오래된 안 읽은 알림이 빠질 수 있어 서버에서 따로 읽는다.
 * 안 읽은 수가 바뀌면(읽음 처리·새 알림) 다시 읽는다.
 */
export function useUnreadNotifications(isActive: Ref<boolean>, unreadCount: Ref<number>) {
  const items = ref<NotificationItem[]>([])
  const isLoading = ref(false)
  const hasError = ref(false)
  const hasMore = ref(false)
  const pages = ref(1)
  let seq = 0

  async function load() {
    const mySeq = ++seq
    isLoading.value = true
    hasError.value = false
    try {
      const rows: NotificationItem[] = []
      let total = 0
      for (let page = 0; page < pages.value; page++) {
        const data = await fetchNotifications(page, PAGE_SIZE, true)
        if (mySeq !== seq) return
        rows.push(...data.content)
        total = data.totalElements
        if (data.content.length < PAGE_SIZE) break
      }
      items.value = [...new Map(rows.map((row) => [row.id, row])).values()]
      hasMore.value = rows.length < total
    } catch (e) {
      toApiError(e) // 화면이 직접 안내한다
      if (mySeq === seq) hasError.value = true
    } finally {
      if (mySeq === seq) isLoading.value = false
    }
  }
  function loadMore() {
    pages.value += 1
    return load()
  }

  watch(
    [isActive, unreadCount],
    ([active]) => {
      if (active) void load()
    },
    { immediate: true },
  )
  return { items, isLoading, hasError, hasMore, load, loadMore }
}
