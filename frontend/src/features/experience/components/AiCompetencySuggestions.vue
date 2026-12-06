<script setup lang="ts">
import aiIcon from '@/assets/icons/ai-sparkle.svg'
import { cn } from '@/utils/cn'
import type { AiSuggestion, AiSuggestionState } from '../types/ai'

// Figma "경험 / AI 역량 추천"(260:3902)과 칩 "칩 / AI 추천 역량"(260:3857). 상태 3가지:
// suggested(점선 테두리 + ✓확정 ✕제외), confirmed(파란 바탕·흰 글자), excluded(회색·취소선 + 되돌리기).
interface Props {
  items: AiSuggestion[]
  confirmedCount: number
  excludedCount: number
}

defineProps<Props>()
defineEmits<{ (e: 'set-state', item: AiSuggestion, state: AiSuggestionState): void }>()

const CHIP =
  'flex items-center gap-2 rounded-full border px-3 py-1 font-component text-sm leading-normal'
</script>

<template>
  <section class="flex flex-col gap-3 rounded-lg border border-border bg-bg p-5" aria-live="polite">
    <header class="flex items-center gap-2">
      <img :src="aiIcon" alt="" class="size-5" />
      <h3 class="flex-1 font-heading text-md text-text">AI 역량 추천</h3>
      <p class="font-component text-xs text-text-muted">
        {{ confirmedCount }}개 확정 · {{ excludedCount }}개 제외
      </p>
    </header>
    <ul class="flex flex-wrap gap-x-2 gap-y-2">
      <li v-for="item in items" :key="item.competency.id">
        <button
          v-if="item.state === 'confirmed'"
          type="button"
          :class="cn(CHIP, 'border-border bg-primary-600 font-semibold text-text-inverse')"
          :aria-label="`${item.competency.name} 확정 취소`"
          @click="$emit('set-state', item, 'suggested')"
        >
          {{ item.competency.name }}
        </button>
        <span
          v-else-if="item.state === 'suggested'"
          :class="cn(CHIP, 'border-dashed border-primary-400 bg-surface')"
        >
          <span class="font-semibold text-primary-800">{{ item.competency.name }}</span>
          <button
            type="button"
            class="font-bold text-mint-600"
            :aria-label="`${item.competency.name} 확정`"
            @click="$emit('set-state', item, 'confirmed')"
          >
            ✓
          </button>
          <button
            type="button"
            class="font-bold text-text-muted"
            :aria-label="`${item.competency.name} 제외`"
            @click="$emit('set-state', item, 'excluded')"
          >
            ✕
          </button>
        </span>
        <span v-else :class="cn(CHIP, 'border-border bg-neutral-100')">
          <span class="font-semibold text-text-muted line-through">{{ item.competency.name }}</span>
          <button
            type="button"
            class="text-xs text-primary-600"
            @click="$emit('set-state', item, 'suggested')"
          >
            되돌리기
          </button>
        </span>
      </li>
    </ul>
    <p class="font-component text-xs text-text-muted">
      확정한 역량은 이 경험에 연결돼 직무 분석에 쓰여요.
    </p>
  </section>
</template>
