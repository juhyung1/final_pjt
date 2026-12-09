// AI 도우미(챗봇) 켜기 스위치. 서버에 대화 API 가 아직 없어서(12/18 동결 뒤로 미룸) 지금은 꺼 둔다.
// false 인 동안 화면의 입력칸·보내기·추천 질문은 모두 막히고, assistantMock.ts 의 규칙 기반 답은 화면에서 불리지 않는다
// (가짜 답이 진짜 AI 답처럼 보이지 않게 하려는 것이다). 서버 대화 API 를 붙일 때 true 로 바꾸고 send() 가 API 를 부르게 고친다.
// 타입을 boolean 으로 적어 둔 것은 false 리터럴로 좁혀져 "항상 막힘"으로 읽히는 것을 피하려는 것이다.
export const ASSISTANT_READY: boolean = false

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
  return isReady && !isReplying && raw.trim().length > 0
}
