import { computed, onBeforeUnmount, reactive, ref, shallowRef, watch } from 'vue'
import { generateImageDraft, imageError } from '@/api/challenges'
import { toApiError } from '@/api/http'
import { refreshAiQuota } from '@/composables/useAiQuota'
import {
  createLatestOnly,
  draftFile,
  GENERATE_FAILED_MESSAGE,
  imageSubmitError,
} from '@/features/admin/challengeImage'
import type { ImageDraftRequest, ImageMode } from '@/types/challenge'

// 고른 파일 하나와 그 미리보기 주소(objectURL). 바꾸거나 비울 때 이전 주소를 해제한다.
function useImageSlot() {
  const file = shallowRef<File | null>(null)
  const preview = ref('')

  function set(next: File | null) {
    if (preview.value) URL.revokeObjectURL(preview.value)
    file.value = next
    preview.value = next ? URL.createObjectURL(next) : ''
  }

  return { file, preview, set }
}

/**
 * A-03 챌린지 이미지. 직접 올린 것과 AI 가 만든 것을 따로 기억하고, 등록에는 지금 고른 방식의 것(file)을 보낸다.
 * takeSubject: AI 가 보고 그릴 제목·설명·직무. 아직 부를 수 없으면 입력칸에 알리고 null 을 돌려준다.
 */
export function useChallengeImage(takeSubject: () => ImageDraftRequest | null) {
  const mode = ref<ImageMode>('upload')
  const slots = { upload: useImageSlot(), ai: useImageSlot() }
  const errors = reactive<Record<ImageMode, string>>({ upload: '', ai: '' })
  const isGenerating = ref(false)
  const status = ref('') // 화면 읽기 프로그램에 알리는 진행 상황
  const latest = createLatestOnly()

  const file = computed(() => slots[mode.value].file.value)
  const preview = computed(() => slots[mode.value].preview.value)
  const error = computed(() => errors[mode.value])

  // 늦게 오는 그림은 버린다. 서버는 끝까지 만들기 때문에 횟수는 쓰인다.
  function cancel() {
    latest.cancel()
    isGenerating.value = false
    status.value = ''
  }

  // 고르는 즉시 형식·크기를 검사한다. 서버도 파일 앞 바이트로 다시 검사한다.
  function pick(next: File | null) {
    const message = imageError(next)
    errors.upload = message
    slots.upload.set(message ? null : next)
  }

  function clear() {
    slots[mode.value].set(null)
    errors[mode.value] = ''
    status.value = ''
  }

  async function generate() {
    if (isGenerating.value) return
    const subject = takeSubject()
    if (!subject) return
    const ticket = latest.start()
    errors.ai = ''
    isGenerating.value = true
    status.value = '이미지를 만드는 중이에요.'
    try {
      const drawn = draftFile(await generateImageDraft(subject))
      if (!latest.isLatest(ticket)) return
      const message = imageError(drawn)
      errors.ai = message ? GENERATE_FAILED_MESSAGE : ''
      if (!message) slots.ai.set(drawn)
      status.value = message ? '' : '이미지를 만들었어요. 미리보기를 확인해 주세요.'
    } catch (e) {
      const err = toApiError(e)
      if (!latest.isLatest(ticket)) return
      errors.ai = err.code === 'UNKNOWN' ? GENERATE_FAILED_MESSAGE : err.message
      status.value = ''
    } finally {
      if (latest.isLatest(ticket)) isGenerating.value = false
      void refreshAiQuota()
    }
  }

  /** 등록 직전 검사. 막아야 하면 이미지 칸에 이유를 보이고 false. */
  function checkBeforeSubmit(): boolean {
    const message =
      imageSubmitError(mode.value, isGenerating.value, file.value !== null) ||
      imageError(file.value)
    errors[mode.value] = message
    return !message
  }

  /** 서버가 이미지를 거절했을 때 */
  function setError(message: string) {
    errors[mode.value] = message
  }

  function reset() {
    cancel()
    for (const key of ['upload', 'ai'] as const) {
      slots[key].set(null)
      errors[key] = ''
    }
    mode.value = 'upload'
  }

  watch(mode, cancel, { flush: 'sync' })
  onBeforeUnmount(reset)

  return {
    mode,
    file,
    preview,
    error,
    isGenerating,
    status,
    pick,
    clear,
    generate,
    checkBeforeSubmit,
    setError,
    reset,
  }
}
