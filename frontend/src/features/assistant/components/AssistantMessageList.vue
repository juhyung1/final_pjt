<script setup lang="ts">
import { useAssistant } from '../composables/useAssistant'
import AssistantBubble from './AssistantBubble.vue'
import AssistantHistoryBar from './AssistantHistoryBar.vue'

// 대화 칸의 말풍선들. 위에는 지난 대화 줄, 옛 대화와 새 대화 사이에는 구분선이 들어간다.
const {
  messages,
  canAsk,
  dividerId,
  historyStatus,
  hasMoreHistory,
  loadMoreHistory,
  retryHistory,
  close,
} = useAssistant()
</script>

<template>
  <AssistantHistoryBar
    v-if="canAsk"
    :status="historyStatus"
    :has-more="hasMoreHistory"
    @more="loadMoreHistory"
    @retry="retryHistory"
  />
  <template v-for="message in messages" :key="message.id">
    <AssistantBubble :message="message" @navigate="close" />
    <p
      v-if="message.id === dividerId"
      class="flex items-center gap-2 text-xs text-text-muted before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border"
    >
      여기부터 새 대화
    </p>
  </template>
</template>
