import { computed, ref, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { useQueryState } from '@/composables/useQueryState'
import { parsePage, withQueryValue } from '@/utils/queryState'
import { deleteLiveScrap, deleteScrap, listScraps } from '@/api/scraps'
import { useToast } from '@/features/notification/composables/useToast'
import { savedPostingKey } from '@/features/posting/savedPosting'
import type { Scrap } from '@/types/posting'

export const SCRAP_PAGE_SIZE = 20

/** S-21 관심 공고 화면의 상태. 삭제(해제)는 확인 창을 거친다. 지원 상태는 지원 관리(S-34)가 맡는다. */
export function useScrapList() {
  const route = useRoute()
  const router = useRouter()
  const items = ref<Scrap[]>([])
  // 쪽 번호는 주소의 ?page= 와 이어 둔다(새로고침·뒤로 가기 때 같은 쪽). 0쪽이면 주소에서 지운다.
  const page = useQueryState('page', { fallback: 0, parse: parsePage, serialize: String })
  const total = ref(0)
  const loading = ref(false)
  const busy = ref(false)
  // error 는 삭제 창의 오류, loadError 는 목록을 읽지 못한 이유다. 뒤에서 도는 새로고침의 실패가 창에 섞이지 않게 나눈다.
  const error = ref('')
  const loadError = ref('')
  const deleteOpen = ref(false)
  const selected = ref<Scrap | null>(null)

  const totalPages = computed(() => Math.max(1, Math.ceil(total.value / SCRAP_PAGE_SIZE)))

  const { showToast } = useToast()
  let loadSeq = 0 // 늦게 온 옛 응답이 나중에 읽은 목록(지운 줄 등)을 덮지 않게 마지막 요청만 반영한다

  // keepList: 삭제 뒤 다시 읽을 때. 로딩 표시로 목록을 바꾸면 화면이 짧아져 스크롤이 위로 튀므로 보이는 목록을 둔 채 값만 바꾼다.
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

  function openDelete(item: Scrap) {
    selected.value = item
    error.value = ''
    deleteOpen.value = true
  }

  // 등록 공고와 실시간 공공기관 공고의 저장 id 는 겹칠 수 있어 종류까지 같아야 같은 줄이다.
  const isSame = (a: Scrap, b: Scrap) => savedPostingKey(a) === savedPostingKey(b)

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

  // 쪽 번호가 바뀌면(쪽 이동·뒤로 가기) 다시 불러온다
  watch(page, () => void load())
  // 누른 쪽 이동은 방문 기록을 남겨 뒤로 가기로 앞 쪽에 돌아온다(다른 목록과 같다). 빈 쪽 보정(page.value--)은 기록을 덮어쓴다.
  function changePage(next: number) {
    if (next === page.value) return
    void router.push({ query: withQueryValue(route.query, 'page', String(next), '0') })
  }

  onMounted(() => load())

  return {
    items,
    page,
    total,
    totalPages,
    loading,
    busy,
    error,
    loadError,
    deleteOpen,
    refresh,
    openDelete,
    remove,
    changePage,
  }
}
