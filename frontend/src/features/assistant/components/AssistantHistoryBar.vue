<script setup lang="ts">
import { nextTick } from 'vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import type { HistoryStatus } from '../types/assistant'

// 대화 칸 맨 위의 지난 대화 줄: 더 보기 · 불러오는 중 · 실패 안내와 다시 시도.
interface Props {
  status: HistoryStatus
  hasMore: boolean
}

const { status, hasMore } = defineProps<Props>()
const emit = defineEmits<{ (e: 'more' | 'retry'): void }>()

// 누른 버튼이 사라지면 포커스가 창 밖으로 빠져 Esc 가 듣지 않는다. 패널로 돌려 둔다.
function press(event: MouseEvent, action: 'more' | 'retry') {
  const button = event.currentTarget as HTMLElement
  const panel = button.closest<HTMLElement>('[role=dialog]')
  emit(action)
  void nextTick(() => {
    if (!button.isConnected) panel?.focus({ preventScroll: true })
  })
}
</script>

<template>
  <div
    v-if="hasMore || status !== 'idle'"
    class="flex justify-center text-center text-xs text-text-muted"
    :data-has-more="hasMore || undefined"
  >
    <p v-if="status === 'failed'">
      이전 대화를 불러오지 못했어요.
      <BaseTextButton size="sm" class="ml-2" @click="press($event, 'retry')">
        다시 시도
      </BaseTextButton>
    </p>
    <BaseTextButton
      v-else-if="hasMore"
      size="sm"
      :aria-disabled="status === 'loading' || undefined"
      @click="press($event, 'more')"
    >
      {{ status === 'loading' ? '이전 대화를 불러오는 중…' : '이전 대화 더 보기' }}
    </BaseTextButton>
    <p v-else>이전 대화를 불러오는 중…</p>
  </div>
</template>
