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
import { useToast } from '@/features/notification/composables/useToast'
import { savedPostingKey } from '@/features/posting/savedPosting'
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
  // error 는 수정·삭제 창의 오류, loadError 는 목록을 읽지 못한 이유다. 뒤에서 도는 새로고침의 실패가 창에 섞이지 않게 나눈다.
  const error = ref('')
  const loadError = ref('')
  const editOpen = ref(false)
  const deleteOpen = ref(false)
  const selected = ref<Scrap | null>(null)
  const form = reactive({ reason: '', note: '' })

  const totalPages = computed(() => Math.max(1, Math.ceil(total.value / SCRAP_PAGE_SIZE)))

  const { showToast } = useToast()
  let loadSeq = 0 // 늦게 온 옛 응답이 나중에 읽은 목록(지운 줄 등)을 덮지 않게 마지막 요청만 반영한다

  // keepList: 수정·삭제 뒤 다시 읽을 때. 로딩 표시로 목록을 바꾸면 화면이 짧아져 스크롤이 위로 튀므로 보이는 목록을 둔 채 값만 바꾼다.
  async function load(keepList = false) {
    const seq = ++loadSeq
    if (!keepList) loading.value = true
    loadError.value = ''
    error.value = ''
    try {
      const data = await listScraps(page.value)
      if (seq !== loadSeq) return
      if (!data.content.length && page.value > 0) {
        page.value-- // watch(page) 가 앞 쪽을 다시 불러온다
        return
      }
      items.value = data.content
      total.value = data.totalElements
    } catch (e) {
      if (seq !== loadSeq) return
      loadError.value = toApiError(e).message
      // 목록을 둔 채 실패하면 위의 오류 줄이 화면 밖일 수 있어 토스트로도 알린다.
      if (keepList) {
        showToast({
          title: '목록을 새로 받지 못했어요',
          description: '방금 바꾼 내용은 저장됐어요.',
          icon: 'ai-fail',
          placement: 'content',
          action: { label: '다시 시도', onClick: () => void refresh() },
        })
      }
    } finally {
      if (seq === loadSeq) loading.value = false
    }
  }
  /** 보이는 목록이 있으면 둔 채, 없으면 로딩 표시와 함께 다시 읽는다. */
  const refresh = () => load(items.value.length > 0)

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

  // 등록 공고와 실시간 공공기관 공고의 저장 id 는 겹칠 수 있어 종류까지 같아야 같은 줄이다.
  const isSame = (a: Scrap, b: Scrap) => savedPostingKey(a) === savedPostingKey(b)

  async function save() {
    if (!selected.value) return
    const target = selected.value
    const payload = { reason: form.reason.trim(), note: form.note.trim() || null }
    const problems = validateScrap(payload)
    if (problems.length) {
      error.value = problems.map((p) => p.reason).join(' ')
      return
    }
    busy.value = true
    error.value = ''
    try {
      const update = target.livePostingId ? updateLiveScrap : updateScrap
      await update(target.id, payload)
    } catch (e) {
      error.value = toApiError(e).message
      return
    } finally {
      busy.value = false // 새로고침을 기다리는 동안 다음 창이 "저장 중"으로 잠기지 않게 먼저 푼다
    }
    editOpen.value = false
    items.value = items.value.map((item) => (isSame(item, target) ? { ...item, ...payload } : item))
    await refresh()
  }

  async function remove() {
    if (!selected.value) return
    const target = selected.value
    busy.value = true
    error.value = ''
    try {
      const drop = target.livePostingId ? deleteLiveScrap : deleteScrap
      await drop(target.id)
    } catch (e) {
      error.value = toApiError(e).message
      return
    } finally {
      busy.value = false
    }
    deleteOpen.value = false
    // 지운 줄은 바로 뺀다. 새로고침 전에 또 눌러 "찾을 수 없어요"가 나지 않게 한다.
    items.value = items.value.filter((item) => !isSame(item, target))
    total.value = Math.max(0, total.value - 1)
    await refresh()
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

  onMounted(() => load())

  return {
    tab,
    items,
    page,
    total,
    totalPages,
    loading,
    busy,
    error,
    loadError,
    editOpen,
    deleteOpen,
    form,
    noteMax: SCRAP_NOTE_MAX,
    selectTab,
    refresh,
    openEdit,
    openDelete,
    save,
    remove,
    changePage,
  }
}
