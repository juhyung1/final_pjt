import { onMounted, ref } from 'vue'
import { toApiError } from '@/api/http'
import { listPopularPosts } from '@/api/posts'
import type { ApiError } from '@/types/api'
import type { PostItem } from '@/types/community'

/** 커뮤니티 사이드바 인기글(12/21 QA). 화면이 열릴 때 받는다. 실패해도 게시판 목록은 그대로 쓴다(카드 안에서 다시 시도). */
export function usePopularPosts() {
  const items = ref<PostItem[] | null>(null) // null = 아직 못 받음
  const loading = ref(false)
  const error = ref<ApiError | null>(null)

  async function load() {
    loading.value = true
    error.value = null
    try {
      items.value = await listPopularPosts()
    } catch (e) {
      error.value = toApiError(e)
    } finally {
      loading.value = false
    }
  }

  onMounted(load)
  return { items, loading, error, load }
}
