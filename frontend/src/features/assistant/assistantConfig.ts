// 초기에는 요청하지 않는다. 실제 활성 여부는 로그인 후 /assistant/config 응답으로 판단한다.
export const ASSISTANT_READY: boolean = false

export const SUGGESTED_QUESTIONS = [
  '경험 기록은 어디에서 하나요?',
  '직무 분석 점수는 어떻게 확인하나요?',
  '직무 정보와 요구 역량은 어디에서 보나요?',
] as const

/** 입력칸 placeholder 와 보내기 버튼 title 에 쓰는 짧은 이유 */
export const ASSISTANT_NOT_READY_REASON = '챗봇은 준비 중이에요. 곧 만나요.'

/** 입력줄 위에 항상 보이는 안내와 첫 말풍선 글(placeholder 만으로는 입력 뒤에 사라져서 따로 보인다) */
export const ASSISTANT_NOT_READY_NOTICE =
  '챗봇은 아직 준비 중이라 질문을 받을 수 없어요. 기능이 열리면 여기서 물어볼 수 있어요.'

/** 질문을 보낼 수 있는지. 켜져 있어야 하고, 내용이 있어야 하고, 이미 답을 기다리는 중이 아니어야 한다 */
export function canSendQuestion(
  raw: string,
  isReplying: boolean,
  isReady: boolean = ASSISTANT_READY,
): boolean {
  return isReady && !isReplying && raw.trim().length > 0 && raw.length <= 500
}
