import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { toApiError } from '@/api/http'
import { getSavedCover, putSavedCover } from '@/api/savedCovers'
import { useToast } from '@/features/notification/composables/useToast'
import type { SavedCover, SavedCoverValue } from '@/types/savedCover'
import { hasCoverContent, isCoverComplete } from '../savedCover'

interface Options {
  postingId: () => string
  /** 지금 화면의 글 */
  value: () => SavedCoverValue
  /** 저장에 성공했다. 저장한 글을 넘긴다(그 사이 더 쓴 글은 화면에 그대로 있다) */
  onSaved: (value: SavedCoverValue) => void
}

/**
 * 자소서 한 건의 서버 저장. 읽었던 version 을 함께 보내, 다른 기기에서 먼저 저장했으면 서버가 409 로 막는다.
 * 그때는 덮어쓸지 묻고(conflictOpen), 확인하면 지금 version 을 다시 읽어 저장한다.
 */
export function useSavedCover({ postingId, value, onSaved }: Options) {
  const saving = ref(false)
  const error = ref('')
  const conflictOpen = ref(false)
  const savedAt = ref<string | null>(null)
  const savedJson = ref('')
  // 마지막 저장이 "최종본 저장"이면 그때 보낸 값. 그냥 "저장"하면 비운다(서버에서 작성 중으로 바뀌므로 최종본 저장을 다시 누를 수 있어야 한다).
  const finalJson = ref('')
  let loadedFinal = false
  let version = 0
  let askedFinal = false
  let seq = 0 // 공고를 옮기면 앞 공고의 늦은 응답을 버린다
  const { showToast } = useToast()

  const currentJson = computed(() => JSON.stringify(value()))
  const isDirty = computed(() => currentJson.value !== savedJson.value && hasCoverContent(value()))
  const isFinalSaved = computed(
    () => finalJson.value !== '' && finalJson.value === currentJson.value,
  )

  function note(cover: SavedCover | null) {
    version = cover?.version ?? 0
    savedAt.value = cover?.updatedAt ?? null
    loadedFinal = cover?.finished ?? false
  }

  /** 다른 공고나 AI 결과를 열 때: 저장한 적 없는 상태로 되돌린다. */
  function reset() {
    seq++
    saving.value = false
    error.value = ''
    conflictOpen.value = false
    savedJson.value = ''
    finalJson.value = ''
    note(null)
  }

  /** 저장한 글을 읽는다. 없거나 못 읽으면 null 이고, 못 읽었으면 안내를 남긴다(그 상태로 저장하면 서버가 409 로 확인해 준다). */
  async function load(): Promise<SavedCover | null> {
    reset()
    const mine = seq
    try {
      const cover = await getSavedCover(postingId())
      if (mine !== seq) return null
      note(cover)
      return cover
    } catch {
      if (mine === seq) error.value = '저장한 글을 불러오지 못했어요. 새로고침해 주세요.'
      return null
    }
  }

  /** 화면에 저장한 글을 채운 뒤 부른다. 지금 글을 "저장된 글"로 본다. */
  function markClean() {
    savedJson.value = currentJson.value
    finalJson.value = loadedFinal ? currentJson.value : ''
  }

  async function save(final = false, overwrite = false): Promise<boolean> {
    if (saving.value) return false
    const target = postingId()
    const mine = seq
    const sent = JSON.parse(currentJson.value) as SavedCoverValue
    if (!hasCoverContent(sent)) {
      error.value = '문항이나 글을 먼저 입력해 주세요.'
      return false
    }
    const finished = final && isCoverComplete(sent)
    askedFinal = final
    saving.value = true
    error.value = ''
    try {
      if (overwrite) {
        const latest = await getSavedCover(target)
        if (mine !== seq) return false
        version = latest?.version ?? 0
      }
      const cover = await putSavedCover(target, sent, finished, version)
      if (mine !== seq) return false
      note(cover)
      savedJson.value = JSON.stringify(sent)
      finalJson.value = final ? savedJson.value : ''
      conflictOpen.value = false
      onSaved(sent)
      showToast({
        title: finished ? '최종본을 저장했어요' : '자소서를 저장했어요',
        description:
          final && !finished
            ? '비어 있는 문항까지 채우면 최종본이 돼요.'
            : '채용 공고 메뉴의 자소서에서 다시 볼 수 있어요.',
      })
      return true
    } catch (e) {
      if (mine !== seq) return false
      const err = toApiError(e)
      if (err.code === 'COVER_LETTER_CONFLICT') conflictOpen.value = true
      else error.value = err.message
      return false
    } finally {
      if (mine === seq) saving.value = false
    }
  }
  const overwrite = () => save(askedFinal, true)

  // 저장하지 않은 글이 있을 때 탭을 닫으면 브라우저가 한 번 묻는다. 화면 안 이동은 임시저장이 지켜 준다.
  function onBeforeUnload(event: BeforeUnloadEvent) {
    if (isDirty.value) event.preventDefault()
  }
  onMounted(() => window.addEventListener('beforeunload', onBeforeUnload))
  onBeforeUnmount(() => {
    seq++
    window.removeEventListener('beforeunload', onBeforeUnload)
  })

  return {
    saving,
    error,
    conflictOpen,
    savedAt,
    isDirty,
    isFinalSaved,
    reset,
    load,
    markClean,
    save,
    overwrite,
  }
}
