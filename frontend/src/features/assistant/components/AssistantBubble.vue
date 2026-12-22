<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { cn } from '@/utils/cn'
import type { ChatMessage } from '../types/assistant'

// Figma "챗봇 / 말풍선"(role=user·bot): 안쪽 여백 12, 글자 14. 사용자는 primary-600 바탕·흰 글자(오른쪽 아래 모서리 4),
// 답변은 neutral-50 바탕(왼쪽 아래 모서리 4)에 근거 칩("근거 · …")이 붙는다.
// 거절 답(범위 밖·근거 부족)의 칩은 근거가 아니라 갈 만한 화면이라 "바로가기 · …"로 보이고 원문은 펼치지 않는다.
// 누가 한 말인지 위치로도 보이게 답변은 왼쪽(오른쪽을 비움), 내 질문은 오른쪽(왼쪽을 비움)에 붙인다(12/22 QA).
// 너비는 고정 260 대신 대화 칸의 5/6 까지라서 패널 크기를 바꾸면 말풍선도 따라 커진다.
interface Props {
  message: ChatMessage
}

const { message } = defineProps<Props>()
// 링크 이름은 보이는 글자 그대로 "근거 · 직무 분석"이다. 근거 링크를 누르면 화면이 바뀌므로 패널을 닫아 새 화면을 가리지 않게 한다.
const emit = defineEmits<{ (e: 'navigate'): void }>()
const CHIP_CLASS = 'rounded-full border border-border bg-surface px-2 py-1 text-xs text-primary-600'
</script>

<template>
  <div
    data-message
    :class="
      cn(
        'flex max-w-5/6 flex-col gap-2 rounded-lg p-3 text-sm wrap-anywhere',
        message.role === 'user'
          ? 'self-end rounded-br-sm bg-primary-600 text-white'
          : 'self-start rounded-bl-sm bg-neutral-50 text-text',
      )
    "
  >
    <p class="whitespace-pre-line">{{ message.text }}</p>
    <ul v-if="message.sources.length" class="flex flex-wrap gap-1">
      <li v-for="(source, index) in message.sources" :key="`${index}-${source.label}`">
        <RouterLink
          v-if="source.to"
          :to="source.to"
          :class="
            cn(
              CHIP_CLASS,
              'inline-flex min-h-8 items-center font-semibold transition-colors duration-fast ease-out-soft hover:bg-primary-50',
            )
          "
          @click="emit('navigate')"
        >
          {{ message.isGuide ? '바로가기' : '근거' }} · {{ source.label }}
        </RouterLink>
        <span v-else :class="cn(CHIP_CLASS, 'inline-block')">
          {{ message.isGuide ? '바로가기' : '근거' }} · {{ source.label }}
        </span>
        <details v-if="source.text && !message.isGuide" class="mt-1 text-xs text-text-muted">
          <summary class="cursor-pointer">근거 원문</summary>
          <p class="mt-1 whitespace-pre-line">{{ source.text }}</p>
        </details>
      </li>
    </ul>
  </div>
</template>
