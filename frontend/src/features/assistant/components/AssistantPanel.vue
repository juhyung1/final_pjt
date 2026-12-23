<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import AiQuotaNotice from '@/components/ai/AiQuotaNotice.vue'
import AiStatus from '@/components/ai/AiStatus.vue'
import AiStopButton from '@/components/ai/AiStopButton.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import { submitOnShortcut } from '@/utils/formShortcut'
import { isEscape } from '@/utils/keyboard'
import { ASSISTANT_NOT_READY_REASON, SUGGESTED_QUESTIONS } from '../assistantConfig'
import { useAlertClearance } from '../composables/useAlertClearance'
import { useAssistant } from '../composables/useAssistant'
import { useAssistantSize } from '../composables/useAssistantSize'
import { useChatScroll } from '../composables/useChatScroll'
import AssistantMessageList from './AssistantMessageList.vue'
import AssistantPanelHeader from './AssistantPanelHeader.vue'

// Figma "챗봇 / 패널"(state=open): 처음 크기는 380×560 이고 왼쪽 위 모서리를 끌어 바꾼다(모바일은 폭을 다 쓴다).
// 로그인·서버 설정이 허용할 때만 입력한다. 답은 기존 AI 작업의 상태 조회로 받고 근거 원문과 함께 보여 준다.
const {
  messages,
  isReplying,
  canAsk,
  canStartNew,
  isBeforeFirstQuestion,
  newChat,
  isEnabled,
  status,
  error,
  stoppedWaiting,
  send,
  close,
  retry,
  cancel,
  resume,
} = useAssistant()
const { sizeStyle } = useAssistantSize()
const draft = ref('')
const input = ref<HTMLInputElement | null>(null)
const log = ref<HTMLElement | null>(null)
const panel = ref<HTMLElement | null>(null)

// 한글 조합 중의 Esc 는 조합 취소용이라 패널을 닫지 않는다
function onEscape(event: KeyboardEvent) {
  if (isEscape(event)) close()
}

// 누른 버튼이 비활성이 되면 포커스가 빠지므로 입력칸으로 옮긴다
function startNewChat() {
  newChat()
  input.value?.focus()
}

// 중단 버튼은 누르면 사라지므로 포커스를 입력칸으로 옮긴다
function stop() {
  cancel()
  input.value?.focus()
}

async function submit(text: string) {
  if (!canAsk.value || isReplying.value || !text.trim() || text.length > 500) return
  draft.value = ''
  await send(text)
}

// 입력칸이 막혀 있으면 포커스가 갈 곳이 없어서 패널 자체로 보낸다(Esc 로 닫기가 계속 되도록)
onMounted(() => (canAsk.value ? input.value : panel.value)?.focus())
watch(canAsk, () => {
  draft.value = ''
})
useChatScroll(log, () => messages.value.length)
useAlertClearance(panel)
</script>

<template>
  <section
    ref="panel"
    tabindex="-1"
    role="dialog"
    aria-label="Fitroute AI 도우미"
    :style="sizeStyle"
    class="relative flex h-140 max-h-dvh flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-lg focus:outline-none md:h-(--assistant-height) md:w-(--assistant-width)"
    @keydown.esc.stop="onEscape"
  >
    <AssistantPanelHeader
      :is-enabled="isEnabled"
      :can-ask="canAsk"
      :can-start-new="canStartNew"
      @new-chat="startNewChat"
      @close="close"
    />

    <div ref="log" class="flex flex-1 flex-col gap-4 overflow-y-auto p-4" aria-live="polite">
      <AssistantMessageList />
      <!-- 답이 말풍선으로 붙으므로 완료 띠는 보이지 않는다. 중단 버튼은 입력줄에 있다 -->
      <AiStatus
        v-if="status !== 'succeeded'"
        :status="status"
        :error="error"
        feature="ASSISTANT"
        :resumable="stoppedWaiting"
        @retry="retry"
        @resume="resume"
      />
      <ul v-if="isBeforeFirstQuestion" class="flex flex-col items-start">
        <li v-for="question in SUGGESTED_QUESTIONS" :key="question">
          <button
            type="button"
            class="min-h-10 cursor-pointer py-1 text-left text-sm font-semibold text-primary-700 hover:underline"
            @click="submit(question)"
          >
            {{ question }}
          </button>
        </li>
      </ul>
    </div>

    <div class="flex flex-col gap-2 border-t border-border px-4 py-3">
      <p v-if="!canAsk" id="assistant-not-ready" class="text-xs text-text-muted">
        {{ ASSISTANT_NOT_READY_REASON }}
      </p>
      <form class="flex items-center gap-2" @submit.prevent="submit(draft)">
        <label class="sr-only" for="assistant-input">질문 입력</label>
        <input
          id="assistant-input"
          ref="input"
          v-model="draft"
          type="text"
          maxlength="500"
          autocomplete="off"
          enterkeyhint="send"
          :disabled="!canAsk"
          :placeholder="canAsk ? '이용법·공고·직무 질문 (500자 이내)' : ASSISTANT_NOT_READY_REASON"
          :aria-describedby="canAsk ? undefined : 'assistant-not-ready'"
          class="min-w-0 flex-1 rounded-md border border-border-strong bg-surface px-3 py-2 text-control text-text placeholder:text-text-muted disabled:cursor-not-allowed disabled:bg-neutral-50"
          @keydown="submitOnShortcut"
        />
        <AiStopButton v-if="isReplying" @click="stop" />
        <BaseButton
          v-else
          type="submit"
          :disabled="!canAsk || !draft.trim() || draft.length > 500"
          :title="canAsk ? undefined : ASSISTANT_NOT_READY_REASON"
          :aria-describedby="canAsk ? undefined : 'assistant-not-ready'"
        >
          보내기
        </BaseButton>
      </form>
      <AiQuotaNotice class="block" />
    </div>
  </section>
</template>
