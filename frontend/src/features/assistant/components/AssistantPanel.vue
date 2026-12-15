<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCloseButton from '@/components/common/BaseCloseButton.vue'
import BaseIcon from '@/components/common/BaseIcon.vue'
import { submitOnShortcut } from '@/utils/formShortcut'
import { isEscape } from '@/utils/keyboard'
import { SUGGESTED_QUESTIONS } from '../assistantMock'
import { ASSISTANT_NOT_READY_REASON, ASSISTANT_READY } from '../assistantConfig'
import { useAssistant } from '../composables/useAssistant'
import AssistantBubble from './AssistantBubble.vue'

// Figma "챗봇 / 패널"(state=open) 380×560: 머리말(아이콘·"fitroute AI 도우미"·"AI 답변은 준비 중이에요"·닫기) ·
// 대화(말풍선 + 추천 질문 알약) · 입력(입력칸 + 보내기). 열리면 입력칸으로 포커스가 가고 Esc 로 닫힌다. 답변은 mock 이다.
// ASSISTANT_READY(assistantConfig.ts)가 false 인 동안은 서버 대화 API 가 없어서 입력칸·보내기·추천 질문을 막고 이유를 보여 준다
// (mock 답이 진짜 AI 답처럼 보이지 않게). 막힌 동안 추천 질문은 숨긴다: 누를 수 없는 버튼 세 개를 늘어놓으면 "고장 났나" 로 읽히고,
// 근거 링크가 달린 mock 답으로 이어지는 입구라서 켜질 때까지 보이지 않게 둔다.
const { messages, isReplying, send, close } = useAssistant()
const draft = ref('')
const input = ref<HTMLInputElement | null>(null)
const log = ref<HTMLElement | null>(null)
const panel = ref<HTMLElement | null>(null)

// 한글 조합 중의 Esc 는 조합 취소용이라 패널을 닫지 않는다
function onEscape(event: KeyboardEvent) {
  if (isEscape(event)) close()
}

async function submit(text: string) {
  if (!ASSISTANT_READY) return
  draft.value = ''
  await send(text)
}

// 입력칸이 막혀 있으면 포커스가 갈 곳이 없어서 패널 자체로 보낸다(Esc 로 닫기가 계속 되도록)
onMounted(() => (ASSISTANT_READY ? input.value : panel.value)?.focus())
// 새 말풍선이 생기면 맨 아래로 내린다.
watch(
  () => messages.value.length,
  async () => {
    await nextTick()
    log.value?.scrollTo({ top: log.value.scrollHeight })
  },
)
</script>

<template>
  <section
    ref="panel"
    tabindex="-1"
    role="dialog"
    aria-label="Fitroute AI 도우미"
    class="flex h-140 max-h-dvh flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-lg focus:outline-none"
    @keydown.esc.stop="onEscape"
  >
    <header class="flex items-center gap-2 border-b border-border px-4 py-3">
      <BaseIcon name="ai-success" class="text-primary-600" />
      <div class="flex min-w-0 flex-1 flex-col">
        <h2 class="font-body text-md font-bold text-text">Fitroute AI 도우미</h2>
        <p class="text-xs text-text-muted">AI 답변은 준비 중이에요</p>
      </div>
      <BaseCloseButton label="AI 도우미 닫기" @click="close" />
    </header>

    <div ref="log" class="flex flex-1 flex-col gap-3 overflow-y-auto p-4" aria-live="polite">
      <AssistantBubble
        v-for="message in messages"
        :key="message.id"
        :message="message"
        @navigate="close"
      />
      <p v-if="isReplying" class="text-xs text-text-muted">답변을 찾고 있어요…</p>
      <ul v-if="ASSISTANT_READY" class="flex flex-wrap gap-2">
        <li v-for="question in SUGGESTED_QUESTIONS" :key="question">
          <button
            type="button"
            class="rounded-full border border-primary-100 px-3 py-1 text-xs font-semibold text-primary-800 transition-colors duration-fast ease-out-soft hover:bg-primary-50"
            :disabled="!ASSISTANT_READY || isReplying"
            @click="submit(question)"
          >
            {{ question }}
          </button>
        </li>
      </ul>
    </div>

    <div class="flex flex-col gap-2 border-t border-border px-4 py-3">
      <p v-if="!ASSISTANT_READY" id="assistant-not-ready" class="text-xs text-text-muted">
        {{ ASSISTANT_NOT_READY_REASON }}
      </p>
      <form class="flex items-center gap-2" @submit.prevent="submit(draft)">
        <label class="sr-only" for="assistant-input">질문 입력</label>
        <input
          id="assistant-input"
          ref="input"
          v-model="draft"
          type="text"
          autocomplete="off"
          enterkeyhint="send"
          :disabled="!ASSISTANT_READY"
          :placeholder="ASSISTANT_READY ? '궁금한 것을 물어보세요' : ASSISTANT_NOT_READY_REASON"
          :aria-describedby="ASSISTANT_READY ? undefined : 'assistant-not-ready'"
          class="min-w-0 flex-1 rounded-md border border-border-strong bg-surface px-3 py-2 text-control text-text placeholder:text-text-muted disabled:cursor-not-allowed disabled:bg-neutral-50"
          @keydown="submitOnShortcut"
        />
        <BaseButton
          type="submit"
          :disabled="!ASSISTANT_READY || !draft.trim()"
          :title="ASSISTANT_READY ? undefined : ASSISTANT_NOT_READY_REASON"
          :aria-describedby="ASSISTANT_READY ? undefined : 'assistant-not-ready'"
          :loading="isReplying"
          loading-text="전송 중…"
        >
          보내기
        </BaseButton>
      </form>
    </div>
  </section>
</template>
