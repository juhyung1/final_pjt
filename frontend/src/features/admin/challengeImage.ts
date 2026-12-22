// A-03 챌린지 이미지의 '직접 올리기 | AI로 만들기' 규칙. Vue·axios 를 불러오지 않아 노드 테스트로 확인한다.
import type { ImageMode } from '../../types/challenge.ts'
import type { Option } from '../../types/common.ts'

export const IMAGE_MODE_OPTIONS: Option<ImageMode>[] = [
  { value: 'upload', label: '직접 올리기' },
  { value: 'ai', label: 'AI로 만들기' },
]

export const NOT_GENERATED_MESSAGE =
  '아직 이미지를 만들지 않았어요. 이미지를 만들거나 직접 올리기로 바꿔 주세요.'
export const GENERATING_MESSAGE = '이미지를 만드는 중이에요. 끝난 뒤 등록해 주세요.'
export const GENERATE_FAILED_MESSAGE =
  '이미지를 만들지 못했어요. 잠시 뒤 다시 시도하거나 직접 올려 주세요.'

/** 이 상태로 등록해도 되는지. 막을 이유가 없으면 빈 문자열(직접 올리기는 이미지 없이도 등록한다). */
export function imageSubmitError(
  mode: ImageMode,
  isGenerating: boolean,
  hasImage: boolean,
): string {
  if (mode !== 'ai') return ''
  if (isGenerating) return GENERATING_MESSAGE
  return hasImage ? '' : NOT_GENERATED_MESSAGE
}

/** 받은 그림을 등록 요청에 실을 파일로 만든다. */
export function draftFile(blob: Blob): File {
  return new File([blob], 'challenge-ai.jpg', { type: blob.type || 'image/jpeg' })
}

/** 가장 최근 요청만 화면에 반영하기 위한 번호표. 방식 전환·초기화·화면 이탈 때 cancel() 한다. */
export function createLatestOnly() {
  let latest = 0
  return {
    start: () => ++latest,
    cancel: () => {
      latest += 1
    },
    isLatest: (ticket: number) => ticket === latest,
  }
}
