import { onBeforeUnmount, ref, shallowRef } from 'vue'
import { generateImageDraft, imageError } from '@/api/challenges'
import { toApiError } from '@/api/http'
import { refreshAiQuota } from '@/composables/useAiQuota'
import {
  createLatestOnly,
  draftFile,
  GENERATE_FAILED_MESSAGE,
  GENERATING_MESSAGE,
} from '@/features/admin/challengeImage'
import type { ImageDraftRequest } from '@/types/challenge'

/**
 * A-03 챌린지 이미지 한 장. "파일 고르기"와 "AI로 만들기"가 같은 자리를 채우고, 나중에 넣은 것이 남는다.
 * takeSubject: AI 가 보고 그릴 제목·설명·직무. 아직 부를 수 없으면 입력칸에 알리고 null 을 돌려준다.
 */
export function useChallengeImage(takeSubject: () => ImageDraftRequest | null) {
  const file = shallowRef<File | null>(null)
  const preview = ref('')
  const isDrawn = ref(false) // 지금 이미지가 AI 가 만든 것인지("다시 만들기" 글자에 쓴다)
  const error = ref('')
  const isGenerating = ref(false)
  const status = ref('') // 화면 읽기 프로그램에 알리는 진행 상황
  const latest = createLatestOnly()

  // 미리보기 주소(objectURL)는 바꾸거나 비울 때 이전 것을 해제한다.
  function set(next: File | null, drawn = false) {
    if (preview.value) URL.revokeObjectURL(preview.value)
    file.value = next
    preview.value = next ? URL.createObjectURL(next) : ''
    isDrawn.value = next !== null && drawn
  }

  // 늦게 오는 그림은 버린다. 서버는 끝까지 만들기 때문에 횟수는 쓰인다.
  function cancel() {
    latest.cancel()
    isGenerating.value = false
    status.value = ''
  }

  // 고르는 즉시 형식·크기를 검사한다. 서버도 파일 앞 바이트로 다시 검사한다.
  // 쓸 수 없는 파일이면 이유만 알리고 넣어 둔 이미지는 그대로 둔다.
  function pick(next: File | null) {
    if (!next) return
    const message = imageError(next)
    error.value = message
    if (message) return
    cancel()
    set(next)
  }

  function clear() {
    set(null)
    error.value = ''
    status.value = ''
  }

  async function generate() {
    if (isGenerating.value) return
    const subject = takeSubject()
    if (!subject) return
    const ticket = latest.start()
    error.value = ''
    isGenerating.value = true
    status.value = '이미지를 만드는 중이에요.'
    try {
      const drawn = draftFile(await generateImageDraft(subject))
      if (!latest.isLatest(ticket)) return
      const message = imageError(drawn)
      error.value = message ? GENERATE_FAILED_MESSAGE : ''
      if (!message) set(drawn, true)
      status.value = message ? '' : '이미지를 만들었어요. 미리보기를 확인해 주세요.'
    } catch (e) {
      const err = toApiError(e)
      if (!latest.isLatest(ticket)) return
      error.value = err.code === 'UNKNOWN' ? GENERATE_FAILED_MESSAGE : err.message
      status.value = ''
    } finally {
      if (latest.isLatest(ticket)) isGenerating.value = false
      void refreshAiQuota()
    }
  }

  /** 등록 직전 검사. 막아야 하면 이미지 칸에 이유를 보이고 false. 이미지는 없어도 등록할 수 있다. */
  function checkBeforeSubmit(): boolean {
    const message = isGenerating.value ? GENERATING_MESSAGE : imageError(file.value)
    error.value = message
    return !message
  }

  /** 서버가 이미지를 거절했을 때 */
  function setError(message: string) {
    error.value = message
  }

  onBeforeUnmount(() => {
    cancel()
    clear()
  })

  return {
    file,
    preview,
    isDrawn,
    error,
    isGenerating,
    status,
    pick,
    clear,
    generate,
    checkBeforeSubmit,
    setError,
  }
}
