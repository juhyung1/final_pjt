// 초기에는 요청하지 않는다. 실제 활성 여부는 로그인 후 /assistant/config 응답으로 판단한다.
export const ASSISTANT_READY: boolean = false

export const SUGGESTED_QUESTIONS = [
  '경험 기록은 어디에서 하나요?',
  '팀 기능은 어떻게 쓰나요?',
  'React를 요구하는 공고는 몇 개예요?',
  '백엔드 개발자는 어떤 일을 하나요?',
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

/**
 * 패널을 열 때 다시 읽은 켜짐 여부(next, 실패하면 null)를 어떻게 반영할지. 바뀐 게 없거나 확인에 실패하면 null(그대로 둔다).
 * 첫 안내 말풍선(<=1개)만 있을 때만 안내 문구를 새로 쓰고, 대화가 시작됐으면 말풍선을 지우지 않는다.
 */
export function recheckOutcome(
  next: boolean | null,
  current: boolean,
  messageCount: number,
): { enabled: boolean; greeting: boolean } | null {
  if (next === null || next === current) return null
  return { enabled: next, greeting: messageCount <= 1 }
}

/**
 * 켜짐 여부 요청의 순서를 가린다. 계정 전환 때의 첫 확인과 패널을 열 때의 재확인이 겹쳐도 한 곳에서만 판단한다.
 * - start(): 요청을 보내기 직전에 부른다. 번호표(ticket)를 돌려준다.
 * - accept(ticket, enabled): 응답이 왔을 때 부른다. 반영해도 되면 true. 아래는 false 다.
 *   확인에 실패한 응답(null), reset() 이전(계정 전환)에 보낸 응답, 이미 반영한 더 새로운 요청보다 오래된 응답.
 *   실패한 응답은 번호를 소모하지 않아서, 먼저 보낸 요청의 성공 응답이 나중에 도착하면 반영된다.
 * - reset(): 계정이 바뀌었을 때. 진행 중인 모든 요청을 버린다.
 */
export function createAvailabilityGate() {
  let epoch = 0
  let issued = 0
  let applied = 0
  return {
    start() {
      return { epoch, seq: ++issued }
    },
    accept(ticket: { epoch: number; seq: number }, enabled: boolean | null): boolean {
      if (enabled === null || ticket.epoch !== epoch || ticket.seq < applied) return false
      applied = ticket.seq
      return true
    },
    reset() {
      epoch++
      applied = issued
    },
  }
}

/** 답을 기다리는 중(접수 대기·실행 중)인 AI 작업 상태 */
export function isReplyingStatus(status: string): boolean {
  return status === 'pending' || status === 'running'
}

/**
 * 이 작업이 끝난 것을 챗봇이 직접 알리는지(열려 있으면 말풍선, 닫혀 있으면 팝업). 그동안 같은 작업의 알림 토스트는 띄우지 않는다.
 * 시간 초과·통신 오류로 확인을 멈췄으면 끝난 때를 챗봇이 모르므로 서버 알림이 대신 알리게 둔다.
 */
export function announcesOwnReply(status: string, isFinishedByServer: boolean): boolean {
  return (
    isReplyingStatus(status) ||
    status === 'succeeded' ||
    (status === 'failed' && isFinishedByServer)
  )
}

/** 패널을 닫아 둔 동안 답변이 끝났을 때 띄울 팝업. 아직 끝나지 않았으면 null. */
export function closedReplyNotice(
  status: string,
): { title: string; icon: 'ai-success' | 'ai-fail'; actionLabel: string } | null {
  if (status === 'succeeded')
    return {
      title: 'AI 도우미의 답변이 도착했어요.',
      icon: 'ai-success',
      actionLabel: '답변 보기',
    }
  if (status === 'failed')
    return {
      title: 'AI 도우미가 답변하지 못했어요.',
      icon: 'ai-fail',
      actionLabel: '확인하기',
    }
  return null
}

/** 스크롤이 맨 아래(최신 대화)에 있는지. 소수점 배율에서도 맞게 조금 넉넉히 본다. */
export function isScrolledToEnd(
  box: { scrollTop: number; clientHeight: number; scrollHeight: number },
  slack = 8,
): boolean {
  return box.scrollHeight - box.clientHeight - box.scrollTop <= slack
}
