// A-03 챌린지 이미지의 규칙. Vue·axios 를 불러오지 않아 노드 테스트로 확인한다.

export const GENERATING_MESSAGE = '이미지를 만드는 중이에요. 끝난 뒤 등록해 주세요.'
export const GENERATE_FAILED_MESSAGE =
  '이미지를 만들지 못했어요. 잠시 뒤 다시 시도하거나 직접 올려 주세요.'

/** 받은 그림을 등록 요청에 실을 파일로 만든다. */
export function draftFile(blob: Blob): File {
  return new File([blob], 'challenge-ai.jpg', { type: blob.type || 'image/jpeg' })
}

/** 가장 최근 요청만 화면에 반영하기 위한 번호표. 파일을 고르거나 초기화·화면 이탈 때 cancel() 한다. */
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
