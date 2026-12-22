<script setup lang="ts">
import BaseButton from './BaseButton.vue'

// 날짜 선택 창 윗줄. 날짜 화면에서는 ‹ 이전 달 · 제목(누르면 연도 목록) · 다음 달 ›, 연도·월 화면에서는 제목과 "날짜로".
// 못 가는 방향은 aria-disabled 로 둔다. disabled 로 두면 그 버튼에 있던 초점이 창 밖으로 빠진다.
interface Props {
  title: string
  isDays: boolean
  hasPrevious: boolean
  hasNext: boolean
}

const { title, isDays, hasPrevious, hasNext } = defineProps<Props>()
defineEmits<{ (e: 'move', delta: number): void; (e: 'toggle'): void }>()
</script>

<template>
  <div class="flex items-center justify-between gap-1">
    <BaseButton
      v-if="isDays"
      class="aria-disabled:opacity-40"
      variant="ghost"
      size="sm"
      aria-label="이전 달"
      :aria-disabled="!hasPrevious"
      @click="$emit('move', -1)"
    >
      ‹
    </BaseButton>
    <BaseButton
      variant="plain"
      size="sm"
      :aria-label="isDays ? `${title}, 연도 고르기` : `${title}, 날짜로 돌아가기`"
      @click="$emit('toggle')"
    >
      <span aria-live="polite">{{ title }}</span>
      <span class="text-text-muted" aria-hidden="true">{{ isDays ? '▾' : '▴' }}</span>
    </BaseButton>
    <BaseButton
      v-if="isDays"
      class="aria-disabled:opacity-40"
      variant="ghost"
      size="sm"
      aria-label="다음 달"
      :aria-disabled="!hasNext"
      @click="$emit('move', 1)"
    >
      ›
    </BaseButton>
  </div>
</template>
