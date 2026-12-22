import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { listMyPosts } from '@/api/posts'
import type { ApiError } from '@/types/api'
import type { ActivityType, PostItem } from '@/types/community'
import { activityFromQuery } from '../communityActivity'

// 12/22 사용자 결정: 게시글 목록은 한 쪽에 10개씩. 쪽 번호는 BasePager 기본값대로 5개씩 묶는다.
export const MY_POST_PAGE_SIZE = 10

const one = (value: unknown): string => {
  const first = Array.isArray(value) ? value[0] : value
  return typeof first === 'string' ? first : ''
}

/**
 * 커뮤니티 내 활동 화면(12/21 QA)의 상태. 종류(type)와 쪽(page)은 주소 쿼리에 둬서
 * 새로고침·뒤로 가기에도 같은 목록이 나온다(게시판 목록 usePostList 와 같은 방식).
 */
export function useMyPostList() {
  const route = useRoute()
  const router = useRouter()

  const type = computed<ActivityType>(() => activityFromQuery(one(route.query.type)))
  const page = computed(() => Math.max(0, Number.parseInt(one(route.query.page), 10) || 0))

  const items = ref<PostItem[]>([])
  const totalElements = ref(0)
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref<ApiError | null>(null)
  const totalPages = computed(() => Math.max(1, Math.ceil(totalElements.value / MY_POST_PAGE_SIZE)))

  // 종류를 바꾸면 첫 쪽부터 본다
  const selectType = (next: ActivityType) =>
    router.push({ name: 'CommunityActivity', query: { type: next } })

  function goToPage(next: number) {
    if (next < 0 || next >= totalPages.value) return
    router.push({
      name: 'CommunityActivity',
      query: { type: type.value, ...(next > 0 ? { page: String(next) } : {}) },
    })
  }

  let requestSeq = 0
  async function load() {
    const seq = ++requestSeq
    loading.value = true
    error.value = null
    try {
      const data = await listMyPosts(type.value, page.value, MY_POST_PAGE_SIZE)
      if (seq !== requestSeq) return
      items.value = data.content
      totalElements.value = data.totalElements ?? 0
      loaded.value = true
      // 좋아요·스크랩을 풀고 돌아와 쪽수가 줄었을 때처럼 없는 쪽이면 마지막 쪽으로 옮긴다(게시판 목록과 같음, PR #704 Codex P2)
      if (data.content.length === 0 && page.value > 0 && totalElements.value > 0) {
        router.replace({ query: { ...route.query, page: String(totalPages.value - 1) } })
      }
    } catch (e) {
      if (seq !== requestSeq) return
      error.value = toApiError(e)
    } finally {
      if (seq === requestSeq) loading.value = false
    }
  }

  watch(
    () => (route.name === 'CommunityActivity' ? `${type.value}:${page.value}` : null),
    (key) => {
      if (key !== null) load()
    },
    { immediate: true },
  )

  return {
    type,
    page,
    items,
    totalElements,
    totalPages,
    loading,
    loaded,
    error,
    selectType,
    goToPage,
    load,
  }
}
