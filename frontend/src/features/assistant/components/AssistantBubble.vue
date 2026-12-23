<script setup lang="ts">
import { nextTick, ref, useId, useTemplateRef } from 'vue'
import { RouterLink } from 'vue-router'
import BaseIcon from '@/components/common/BaseIcon.vue'
import { cn } from '@/utils/cn'
import type { ChatMessage } from '../types/assistant'

// Figma "챗봇 / 말풍선"(role=user·bot): 안쪽 여백 12, 글자 14. 사용자는 primary-600 바탕·흰 글자(오른쪽 아래 모서리 4),
// 답변은 흰 대화 칸에서 말풍선으로 보이게 primary-50 바탕(왼쪽 아래 모서리 4)이다(12/23 QA. 전에는 neutral-50 이라 거의 안 보였다).
// 근거는 상자 없이 "근거 N개 보기" 한 줄만 두고, 누르면 제목(누르면 그 화면으로 이동)과 원문을 펼친다.
// 거절 답(범위 밖·근거 부족)의 링크는 근거가 아니라 갈 만한 화면이라 접지 않고 글자 링크로 보인다.
// 누가 한 말인지 위치로도 보이게 답변은 왼쪽(오른쪽을 비움), 내 질문은 오른쪽(왼쪽을 비움)에 붙인다(12/22 QA).
// 너비는 고정 260 대신 대화 칸의 5/6 까지라서 패널 크기를 바꾸면 말풍선도 따라 커진다.
interface Props {
  message: ChatMessage
}

const { message } = defineProps<Props>()
// 링크를 누르면 화면이 바뀌므로 패널을 닫아 새 화면을 가리지 않게 한다.
const emit = defineEmits<{ (e: 'navigate'): void }>()
const isExpanded = ref(false)
const sourcesId = useId()
const sourcesEl = useTemplateRef<HTMLElement>('sourcesEl')

// 맨 아래 답변에서 펼치면 근거가 입력창 밑에 가려지므로 보이는 만큼만 따라 내린다.
async function toggleSources() {
  isExpanded.value = !isExpanded.value
  await nextTick()
  if (isExpanded.value) sourcesEl.value?.scrollIntoView({ block: 'nearest' })
}
</script>

<template>
  <div
    data-message
    :class="
      cn(
        'flex max-w-5/6 flex-col gap-2 rounded-lg p-3 text-sm wrap-anywhere',
        message.role === 'user'
          ? 'self-end rounded-br-sm bg-primary-600 text-white'
          : 'self-start rounded-bl-sm bg-primary-50 text-text',
      )
    "
  >
    <p class="whitespace-pre-line">{{ message.text }}</p>
    <button
      v-if="message.sources.length && !message.isGuide"
      type="button"
      class="inline-flex min-h-8 cursor-pointer items-center gap-1 self-start text-xs text-text-muted hover:text-text"
      :aria-expanded="isExpanded"
      :aria-controls="sourcesId"
      @click="toggleSources"
    >
      근거 {{ message.sources.length }}개 {{ isExpanded ? '접기' : '보기' }}
      <BaseIcon
        name="chevron-down"
        :class="cn('size-3.5 transition-transform duration-fast', isExpanded && 'rotate-180')"
      />
    </button>
    <ul
      v-if="message.sources.length"
      v-show="message.isGuide || isExpanded"
      :id="sourcesId"
      ref="sourcesEl"
      class="flex flex-col gap-3 text-xs"
    >
      <li v-for="(source, index) in message.sources" :key="`${index}-${source.label}`">
        <RouterLink
          v-if="source.to"
          :to="source.to"
          class="inline-flex min-h-8 items-center font-semibold text-primary-700 underline-offset-2 hover:underline"
          @click="emit('navigate')"
        >
          {{ source.label }}
        </RouterLink>
        <span v-else class="font-semibold">{{ source.label }}</span>
        <p v-if="source.text && !message.isGuide" class="whitespace-pre-line text-text-muted">
          {{ source.text }}
        </p>
      </li>
    </ul>
  </div>
</template>
