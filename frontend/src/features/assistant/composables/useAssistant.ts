import { computed, ref, watch } from 'vue'
import { defineStore, storeToRefs } from 'pinia'
import http from '@/api/http'
import { useAuthStore } from '@/stores/auth'
import { useAiJob } from '@/composables/useAiJob'
import {
  announceAiJobFinished,
  announceAiJobSeen,
  setSelfAnnouncedAiJob,
} from '@/features/notification/composables/useNotifications'
import { useToast } from '@/features/notification/composables/useToast'
import { assistantReply, assistantQuestion } from '../assistantResponse'
import { contextStart, dividerAfter, historyMessages, insertHistory } from '../assistantHistory'
import { useAssistantHistory } from './useAssistantHistory'
import { createLatestSelection } from '../latestSelection'
import {
  ASSISTANT_NOT_READY_NOTICE,
  announcesOwnReply,
  closedReplyNotice,
  createAvailabilityGate,
  canSendQuestion,
  isReplyingStatus,
  recheckOutcome,
} from '../assistantConfig'
import type {
  AssistantAvailability,
  ChatMessage,
  HistoryEntry,
  HistoryParams,
} from '../types/assistant'

const useAssistantStore = defineStore('assistant', () => {
  const auth = useAuthStore()
  const isOpen = ref(false)
  const ai = useAiJob<unknown>({ onFinished: reportFinished })
  const { showToast } = useToast()
  const isEnabled = ref(false)
  const messages = ref<ChatMessage[]>([])
  const isReplying = computed(() => isReplyingStatus(ai.status.value))
  const canAsk = computed(() => auth.isLoggedIn && isEnabled.value)
  let nextId = 1
  let lastShownJob: number | null = null
  const gate = createAvailabilityGate()
  let reopened = false
  // 알림으로 연 결과를 읽어 오는 중인 openJob 의 번호표. 닫을 때 이 요청을 끊으려고 둔다(그동안 상태는 idle 이다).
  let openingToken: number | null = null
  const selection = createLatestSelection()
  // 지금 대화에 답이 들어 있는 작업들. 그 작업의 알림을 누르면 대화를 지우지 않고 패널만 연다.
  let shownJobs = new Set<number>()
  // 닫아 둔 동안 끝나서 아직 보지 못한 작업. 패널을 열 때 "봤다"고 알린다.
  let unseenJob: { id: number; finishedAt?: string | null } | null = null

  const history = useAssistantHistory({ request: requestHistory, show: showHistory })
  const canStartNew = computed(() => canAsk.value && !isReplying.value && messages.value.length > 1)
  // 추천 질문은 첫 질문을 하기 전에만 보인다(지난 대화를 불러오는 동안 잠깐 떴다 사라지지 않게 한다)
  const isBeforeFirstQuestion = computed(
    () =>
      canAsk.value &&
      history.status.value !== 'loading' &&
      messages.value.every((message) => message.role !== 'user'),
  )
  const dividerId = computed(() => dividerAfter(messages.value, history.start.value))

  async function requestHistory(params: HistoryParams): Promise<unknown> {
    // 실패하면 대화 칸에서 직접 안내한다(공통 토스트·로그인 이동 없음)
    const { data } = await http.get<unknown>('/assistant/history', {
      params,
      skipAuthRedirect: true,
      skipErrorToast: true,
    })
    return data
  }

  /** 지난 대화를 넣는다. 넣은 작업은 알림을 눌러도 대화를 지우지 않게 적어 둔다(읽음 신호는 보내지 않는다). */
  function showHistory(entries: HistoryEntry[]) {
    const hidden = new Set(shownJobs)
    // 지금 작업의 질문·답은 실시간 흐름이 넣는다
    if (ai.jobId.value !== null) hidden.add(ai.jobId.value)
    const older = historyMessages(entries, hidden, () => nextId++)
    for (const message of older) shownJobs.add(message.jobId!)
    messages.value = insertHistory(messages.value, older)
  }

  /**
   * 서버가 답변의 최종 결과를 알려 줬을 때. 패널이 열려 있으면 바로 "봤다"고 알린다.
   * 닫혀 있으면 신호를 미룬다. 바로 보내면 아직 보지 못한 답의 완료 알림이 벨에서 읽음 처리된다.
   */
  function reportFinished(id: number, finishedAt?: string | null) {
    if (isOpen.value) {
      void announceAiJobSeen(id, finishedAt)
      return
    }
    unseenJob = { id, finishedAt }
    announceAiJobFinished()
  }

  function open() {
    isOpen.value = true
    if (unseenJob) void announceAiJobSeen(unseenJob.id, unseenJob.finishedAt)
    unseenJob = null
    void syncAvailability()
  }

  /** 지금 대화 그대로 패널만 연다. 먼저 고른 다른 답을 아직 여는 중이면 그 선택은 버린다(늦게 와서 대화를 바꾸지 않게). */
  function openCurrent() {
    selection.invalidate()
    open()
  }

  /** 대화를 비우고 첫 안내만 남긴다. 비운 대화의 답은 보여 준 적이 없으므로 미뤄 둔 "봤다"도 보내지 않는다(벨에 안 읽음으로 남는다). */
  function greeting() {
    shownJobs = new Set()
    unseenJob = null
    messages.value = [
      {
        id: nextId++,
        role: 'bot',
        sources: [],
        text: !auth.isLoggedIn
          ? '로그인하면 서비스 이용법과 직무 정보를 질문할 수 있어요.'
          : isEnabled.value
            ? '서비스 이용법과 공개 직무 자료로 답해 드려요. 개인 기록은 읽지 않으며, 질문마다 하루 AI 한도를 사용해요. 이어서 물으면 앞 질문의 기술·회사·직무·경력 조건만 기억해요.'
            : ASSISTANT_NOT_READY_NOTICE,
      },
    ]
  }

  /** 켜짐 여부를 서버에서 읽는다. 읽지 못하면 null. */
  async function fetchEnabled(): Promise<boolean | null> {
    try {
      const { data } = await http.get<AssistantAvailability>('/assistant/config', {
        skipAuthRedirect: true,
        skipErrorToast: true,
      })
      return data.enabled === true
    } catch {
      // 서버가 없거나 꺼져 있으면 실제 답처럼 보이는 가짜 답을 만들지 않는다.
      return null
    }
  }

  /**
   * 켜짐 여부를 읽어 반영한다. 계정 전환 때의 첫 확인, 패널을 열 때의 재확인, 알림으로 열 때의 확인이 모두 여기를 지난다.
   * 번호표(gate)로 가장 새 응답만 반영하고, 확인에 실패하면 현재 상태를 그대로 둔다.
   * 대화가 시작됐으면 말풍선은 지우지 않고(recheckOutcome), 첫 안내 말풍선만 있을 때만 새 상태의 안내로 바꾼다.
   */
  async function syncAvailability() {
    if (!auth.isLoggedIn) return
    const ticket = gate.start()
    const enabled = await fetchEnabled()
    if (!gate.accept(ticket, enabled)) return
    const outcome = recheckOutcome(enabled, isEnabled.value, messages.value.length)
    if (!outcome) return
    isEnabled.value = outcome.enabled
    if (outcome.greeting) greeting()
  }

  watch(
    () => auth.user?.id ?? null,
    () => {
      selection.invalidate()
      ai.discard()
      gate.reset()
      lastShownJob = null
      nextId = 1
      isEnabled.value = false
      history.reset(auth.user?.id ?? null)
      greeting()
      void syncAvailability()
    },
    { immediate: true },
  )

  // 패널을 처음 열었고 챗봇이 켜져 있으면 최근 대화를 한 번 불러온다
  watch(
    () => isOpen.value && canAsk.value,
    (isReady) => {
      if (isReady) void history.loadFirst()
    },
  )
  watch(ai.jobId, history.note)

  // 이 답변을 챗봇이 직접 알리는 동안에는 같은 작업의 알림 토스트를 겹쳐 띄우지 않는다.
  // 결과를 못 받고 멈추면(시간 초과 직전에 끝난 작업 등) 그사이 건너뛴 알림을 알림 쪽이 대신 띄운다.
  watch([ai.jobId, ai.status, ai.finishedAt], ([id, status, finishedAt]) => {
    const isOwn = announcesOwnReply(status, finishedAt !== null)
    // 중단했으면 건너뛴 알림도 띄우지 않는다
    const isSettled = isOwn ? !isReplyingStatus(status) : ai.stoppedWaiting.value
    setSelfAnnouncedAiJob(isOwn ? id : null, isSettled)
  })

  // 닫아 둔 동안 답변이 끝나면 팝업으로 알린다. 누르면 보던 화면 그대로 패널만 연다.
  watch(ai.status, (status) => {
    const notice = isOpen.value ? null : closedReplyNotice(status)
    if (!notice) return
    const id = ai.jobId.value
    showToast({
      title: notice.title,
      placement: 'top-right',
      // 팝업이 떠 있는 동안 벨에서 다른 답을 열었어도 이 작업의 답·실패를 보여 준다. 접수 전 실패(id 없음)는 대화에만 있다.
      action: {
        label: notice.actionLabel,
        onClick: () => (id === null || id === ai.jobId.value ? openCurrent() : void openJob(id)),
      },
    })
  })

  watch(ai.status, (status) => {
    if (status !== 'succeeded' || ai.jobId.value === lastShownJob) return
    lastShownJob = ai.jobId.value
    if (lastShownJob !== null) shownJobs.add(lastShownJob)
    const jobId = lastShownJob ?? undefined
    if (reopened) {
      const question = assistantQuestion(ai.result.value)
      if (question)
        messages.value.push({ id: nextId++, role: 'user', text: question, sources: [], jobId })
      reopened = false
    }
    const reply = assistantReply(ai.result.value)
    messages.value.push({
      id: nextId++,
      role: 'bot',
      jobId,
      ...(reply ?? {
        text: '답변 형식을 확인하지 못했어요. 잠시 후 다시 질문해 주세요.',
        sources: [],
      }),
    })
  })

  async function send(raw: string) {
    if (!canSendQuestion(raw, isReplying.value, canAsk.value)) return
    selection.invalidate()
    ai.discard()
    reopened = false
    const text = raw.trim()
    const contextAfterId = contextStart(messages.value, history.start.value)
    messages.value.push({ id: nextId++, role: 'user', text, sources: [] })
    await ai.start('ASSISTANT', { question: text, contextAfterId })
  }

  /** 대화를 비우고 첫 안내만 남긴다. 지난 대화는 '이전 대화 더 보기'로만 다시 본다. */
  function newChat() {
    if (!canStartNew.value) return
    selection.invalidate()
    openingToken = null
    history.note(ai.jobId.value)
    for (const id of shownJobs) history.note(id)
    history.startOver()
    ai.discard()
    reopened = false
    greeting()
  }

  async function openJob(id: number) {
    if (!auth.isLoggedIn || !Number.isSafeInteger(id) || id < 1) return
    // 지금 대화의 답변이면(닫아 둔 동안 온 답의 알림을 벨에서 눌렀을 때) 대화를 비우지 않고 패널만 연다.
    const isCurrentJob = id === ai.jobId.value
    if (
      shownJobs.has(id) ||
      (isCurrentJob && announcesOwnReply(ai.status.value, ai.finishedAt.value !== null))
    ) {
      openCurrent()
      return
    }
    const token = selection.start()
    const owner = auth.user?.id
    await syncAvailability()
    if (owner !== auth.user?.id || !selection.isCurrent(token)) return
    ai.discard()
    lastShownJob = null
    // 알림으로 연 결과는 새 대화로 보여 준다(이전 말풍선을 비운다). 켜짐 여부는 위에서 읽은 값을 쓴다.
    // 지금 대화에서 물었지만 시간 초과 등으로 답을 못 받은 작업이면 질문이 이미 있으므로 그 아래에 답만 잇는다.
    reopened = !isCurrentJob
    if (!isCurrentJob) {
      greeting()
      void history.focusJob(id)
    }
    isOpen.value = true
    openingToken = token
    try {
      const accepted = await ai.open(id, 'ASSISTANT', {}, (job) => job.feature === 'ASSISTANT')
      if (!accepted && owner === auth.user?.id && selection.isCurrent(token)) {
        messages.value.push({
          id: nextId++,
          role: 'bot',
          text: 'AI 도우미의 작업이 아니에요.',
          sources: [],
        })
      }
    } catch {
      if (owner === auth.user?.id && selection.isCurrent(token))
        messages.value.push({
          id: nextId++,
          role: 'bot',
          text: '답변을 열 수 없어요. 작업이 삭제됐거나 접근할 수 없는 결과예요.',
          sources: [],
        })
    } finally {
      if (openingToken === token) openingToken = null
    }
  }

  return {
    isOpen,
    isEnabled,
    canAsk,
    isReplying,
    messages,
    canStartNew,
    isBeforeFirstQuestion,
    dividerId,
    historyStatus: history.status,
    hasMoreHistory: history.hasMore,
    loadMoreHistory: history.loadMore,
    retryHistory: history.retry,
    newChat,
    status: ai.status,
    error: ai.error,
    stoppedWaiting: ai.stoppedWaiting,
    send,
    openJob,
    retry: ai.retry,
    cancel: ai.cancel,
    resume: ai.resume,
    open,
    close: () => {
      isOpen.value = false
      // 답을 기다리는 중에 닫아도 계속 받는다. 끝나면 팝업으로 알리고, 다시 열면 대화에 답이 이어져 있다.
      // 알림으로 연 결과를 아직 읽어 오는 중일 때만 그 요청을 끊는다. 번호표를 무효로 해 늦게 온 응답·오류 말풍선을 버린다.
      if (openingToken === null) return
      selection.invalidate()
      openingToken = null
      ai.cancel()
    },
  }
})

export function useAssistant() {
  const store = useAssistantStore()
  return {
    ...storeToRefs(store),
    send: store.send,
    newChat: store.newChat,
    loadMoreHistory: store.loadMoreHistory,
    retryHistory: store.retryHistory,
    openJob: store.openJob,
    open: store.open,
    close: store.close,
    retry: store.retry,
    cancel: store.cancel,
    resume: store.resume,
  }
}
