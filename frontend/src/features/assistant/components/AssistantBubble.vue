<script setup lang="ts">
import { cn } from '@/utils/cn'
import type { ChatMessage } from '../types/assistant'

// Figma "챗봇 / 말풍선"(role=user·bot): 너비 260, 안쪽 여백 12, 글자 14. 사용자는 primary-600 바탕·흰 글자(오른쪽 아래 모서리 4),
// 답변은 neutral-50 바탕(왼쪽 아래 모서리 4)에 근거 칩("근거 · …")이 붙는다.
interface Props {
  message: ChatMessage
}

const { message } = defineProps<Props>()
</script>

<template>
  <div
    :class="
      cn(
        'flex max-w-65 flex-col gap-2 rounded-lg p-3 text-sm',
        message.role === 'user'
          ? 'rounded-br-sm bg-primary-600 text-white'
          : 'rounded-bl-sm bg-neutral-50 text-text',
      )
    "
  >
    <p>{{ message.text }}</p>
    <ul v-if="message.sources.length" class="flex flex-wrap gap-1">
      <li
        v-for="source in message.sources"
        :key="source"
        class="rounded-full border border-border bg-surface px-2 py-1 text-xs text-primary-600"
      >
        {{ source }}
      </li>
    </ul>
  </div>
</template>
