<script setup lang="ts">
import BaseCloseButton from '@/components/common/BaseCloseButton.vue'
import BaseIcon from '@/components/common/BaseIcon.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import AssistantResizeHandle from './AssistantResizeHandle.vue'

// 챗봇 패널 머리말: 크기 조절 손잡이(왼쪽 위 모서리) · 아이콘 · 이름과 상태 한 줄 · 새 대화 · 닫기
interface Props {
  isEnabled: boolean
  /** 로그인했고 챗봇이 켜져 있다('새 대화'를 보인다) */
  canAsk: boolean
  canStartNew: boolean
}

const { isEnabled, canAsk, canStartNew } = defineProps<Props>()
const emit = defineEmits<{ (e: 'close' | 'newChat'): void }>()
</script>

<template>
  <header class="flex items-center gap-2 border-b border-border px-4 py-3">
    <AssistantResizeHandle />
    <BaseIcon name="ai-success" class="text-primary-600" />
    <div class="flex min-w-0 flex-1 flex-col">
      <h2 class="font-body text-md font-bold text-text">Fitroute AI 도우미</h2>
      <p class="text-xs text-text-muted">
        {{ isEnabled ? '공개 자료로 이용법과 직무 정보를 안내해요' : 'AI 답변은 준비 중이에요' }}
      </p>
    </div>
    <BaseTextButton
      v-if="canAsk"
      size="sm"
      class="shrink-0 whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50"
      :disabled="!canStartNew"
      @click="emit('newChat')"
    >
      새 대화
    </BaseTextButton>
    <BaseCloseButton label="AI 도우미 닫기" @click="emit('close')" />
  </header>
</template>
