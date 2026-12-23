import { computed, onMounted, ref } from 'vue'
import { toApiError } from '@/api/http'
import { deleteSavedCover, listSavedCovers } from '@/api/savedCovers'
import { listPostingChoices } from '@/api/schedules'
import type { SavedCoverItem } from '@/types/savedCover'
import type { PostingChoice } from '@/types/schedule'

/** 내 자소서 목록 화면의 상태: 목록 읽기, 지우기 확인, 새로 쓸 공고 고르기. */
export function useSavedCoverList() {
  const items = ref<SavedCoverItem[]>([])
  const loading = ref(true)
  const loadError = ref('')

  async function load() {
    loadError.value = ''
    try {
      items.value = await listSavedCovers()
    } catch (e) {
      loadError.value = toApiError(e).message
    } finally {
      loading.value = false
    }
  }
  onMounted(load)

  // --- 지우기 ---
  const target = ref<SavedCoverItem | null>(null)
  const deleting = ref(false)
  const deleteError = ref('')
  const deleteOpen = computed({
    get: () => target.value !== null,
    set: (open) => {
      if (!open) target.value = null
    },
  })
  function askDelete(item: SavedCoverItem) {
    deleteError.value = ''
    target.value = item
  }
  async function remove() {
    const item = target.value
    if (!item || deleting.value) return
    deleting.value = true
    deleteError.value = ''
    try {
      await deleteSavedCover(item.postingId)
      items.value = items.value.filter((i) => i.postingId !== item.postingId)
      target.value = null
      await load() // AI 결과가 있던 공고는 "AI 초안" 줄로 다시 보인다
    } catch (e) {
      deleteError.value = toApiError(e).message
    } finally {
      deleting.value = false
    }
  }

  // --- 새 자소서 ---
  const newOpen = ref(false)
  const choices = ref<PostingChoice[]>([])
  const choicesLoading = ref(false)
  const choicesError = ref('')
  /** 아직 자소서가 없는 지원 현황·관심 공고 */
  const freshChoices = computed(() =>
    choices.value.filter((c) => !items.value.some((i) => i.postingId === c.postingId)),
  )
  async function openNew() {
    newOpen.value = true
    choicesLoading.value = true
    choicesError.value = ''
    try {
      choices.value = await listPostingChoices()
    } catch (e) {
      choicesError.value = toApiError(e).message
    } finally {
      choicesLoading.value = false
    }
  }

  return {
    items,
    loading,
    loadError,
    load,
    target,
    deleting,
    deleteError,
    deleteOpen,
    askDelete,
    remove,
    newOpen,
    choicesLoading,
    choicesError,
    freshChoices,
    openNew,
  }
}
