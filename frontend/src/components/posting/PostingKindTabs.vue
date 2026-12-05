<script setup lang="ts">
import { cn } from '@/utils/cn'

// S-19 위쪽의 공고 종류 전환: 등록 공고 / 실시간 공공기관. 눌린 쪽은 aria-pressed 로 알린다.
interface Props {
  isLive: boolean
}

defineProps<Props>()
defineEmits<{ (e: 'select', live: boolean): void }>()

const BUTTON = 'min-h-9 cursor-pointer rounded-control border-0 px-4 py-1 text-body-sm'
</script>

<template>
  <div class="inline-flex rounded-row bg-chip-neutral p-0.5" role="group" aria-label="공고 종류">
    <button
      type="button"
      :class="
        cn(BUTTON, !isLive ? 'bg-white font-semibold text-ink' : 'bg-transparent text-ink-soft')
      "
      :aria-pressed="!isLive"
      @click="$emit('select', false)"
    >
      등록 공고
    </button>
    <button
      type="button"
      :class="
        cn(BUTTON, isLive ? 'bg-white font-semibold text-ink' : 'bg-transparent text-ink-soft')
      "
      :aria-pressed="isLive"
      @click="$emit('select', true)"
    >
      실시간 공공기관
    </button>
  </div>
</template>
