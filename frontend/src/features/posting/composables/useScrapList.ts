import { computed, reactive, ref, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { useQueryState } from '@/composables/useQueryState'
import { parsePage } from '@/utils/queryState'
import { SCRAP_NOTE_MAX, validateScrap } from '@/api/postings'
import {
  deleteLiveScrap,
  deleteScrap,
  listScraps,
  updateLiveScrap,
  updateScrap,
} from '@/api/scraps'
import type { ScrapTab } from '@/features/posting/types/view'
import type { Scrap } from '@/types/posting'

export const SCRAP_PAGE_SIZE = 20

/**
 * S-21 관심 공고 화면의 상태. 탭(관심 공고 · 지원 현황)은 주소의 ?tab=applications 에 둬서
 * 새로고침·링크(S-20 "지원 현황 보기")로 와도 같은 탭이 열린다. 수정·삭제는 모달에서 한다.
 */
export function useScrapList() {
  const route = useRoute()
  const router = useRouter()

  const tab = computed<ScrapTab>(() =>
    route.query.tab === 'applications' ? 'applications' : 'scraps',
  )
  function selectTab(next: ScrapTab) {
    router.replace({ query: next === 'scraps' ? {} : { tab: next } })
  }

  const items = ref<Scrap[]>([])
  // 쪽 번호는 주소의 ?page= 와 이어 둔다(새로고침·뒤로 가기 때 같은 쪽). 0쪽이면 주소에서 지운다.
  const page = useQueryState('page', { fallback: 0, parse: parsePage, serialize: String })
  const total = ref(0)
  const loading = ref(false)
  const busy = ref(false)
  const error = ref('')
  const editOpen = ref(false)
  const deleteOpen = ref(false)
  const selected = ref<Scrap | null>(null)
  const form = reactive({ reason: '', note: '' })

  const totalPages = computed(() => Math.max(1, Math.ceil(total.value / SCRAP_PAGE_SIZE)))

  async function load() {
    loading.value = true
    error.value = ''
    try {
      const data = await listScraps(page.value)
      if (!data.content.length && page.value > 0) {
        page.value-- // watch(page) 가 앞 쪽을 다시 불러온다
        return
      }
      items.value = data.content
      total.value = data.totalElements
    } catch (e) {
      error.value = toApiError(e).message
    } finally {
      loading.value = false
    }
  }

  function openEdit(item: Scrap) {
    selected.value = item
    form.reason = item.reason
    form.note = item.note || ''
    error.value = ''
    editOpen.value = true
  }

  function openDelete(item: Scrap) {
    selected.value = item
    error.value = ''
    deleteOpen.value = true
  }

  async function save() {
    if (!selected.value) return
    const payload = { reason: form.reason.trim(), note: form.note.trim() || null }
    const problems = validateScrap(payload)
    if (problems.length) {
      error.value = problems.map((p) => p.reason).join(' ')
      return
    }
    busy.value = true
    error.value = ''
    try {
      const update = selected.value.livePostingId ? updateLiveScrap : updateScrap
      await update(selected.value.id, payload)
      editOpen.value = false
      await load()
    } catch (e) {
      error.value = toApiError(e).message
    } finally {
      busy.value = false
    }
  }

  async function remove() {
    if (!selected.value) return
    busy.value = true
    error.value = ''
    try {
      const drop = selected.value.livePostingId ? deleteLiveScrap : deleteScrap
      await drop(selected.value.id)
      deleteOpen.value = false
      await load()
    } catch (e) {
      error.value = toApiError(e).message
    } finally {
      busy.value = false
    }
  }

  // 쪽 번호가 바뀌거나(쪽 이동·뒤로 가기) 관심 공고 탭으로 돌아오면 다시 불러온다. 지원 현황 탭에서는 건드리지 않는다.
  // 탭을 바꾸면 쪽이 0 으로 리셋되는데 지원 탭 동안은 불러오지 않으므로, 돌아올 때 불러와야 목록과 쪽 번호가 맞는다.
  // 둘이 한꺼번에 바뀌어도 watch 하나라 한 번만 불러온다.
  watch([tab, page], ([nextTab]) => {
    if (nextTab === 'scraps') void load()
  })
  function changePage(next: number) {
    page.value = next
  }

  onMounted(load)

  return {
    tab,
    items,
    page,
    total,
    totalPages,
    loading,
    busy,
    error,
    editOpen,
    deleteOpen,
    form,
    noteMax: SCRAP_NOTE_MAX,
    selectTab,
    load,
    openEdit,
    openDelete,
    save,
    remove,
    changePage,
  }
}
