<script setup lang="ts">
import aiIcon from '@/assets/icons/ai-sparkle.svg'
import { cn } from '@/utils/cn'
import type { AiSuggestion } from '../types/ai'

// Figma "경험 / AI 역량 추천"(260:3902)과 칩 "칩 / AI 추천 역량"(260:3857). 상태 3가지:
// suggested(점선 테두리 + ✓확정 ✕제외), confirmed(파란 바탕·흰 글자), excluded(회색·취소선).
// 서버는 한 번 정한 결정을 되돌릴 수 없어서 Figma 의 "확정 취소"·"되돌리기"는 두지 않았다(되돌릴 API 없음).
interface Props {
  items: AiSuggestion[]
  confirmedCount: number
  excludedCount: number
  /** 추천을 받은 뒤 경험이 고쳐져서 수락할 수 없다(서버 stale). */
  isStale?: boolean
  /** 결정 요청을 보내는 중이면 ✓·✕ 를 잠근다. */
  isDeciding?: boolean
  /** 저장 전(새 기록) 모드: ✓·✕ 가 화면에서만 정해지고 저장 때 붙는다. */
  isDraft?: boolean
}

const { isStale = false, isDeciding = false, isDraft = false } = defineProps<Props>()
defineEmits<{ (e: 'decide', item: AiSuggestion, state: 'confirmed' | 'excluded'): void }>()

const CHIP =
  'flex items-center gap-2 rounded-full border px-3 py-1 font-component text-chip leading-normal'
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
    <p v-if="isStale" class="text-xs text-danger-ink" role="alert">
      추천을 받은 뒤 기록이 고쳐졌어요. 역량 추천을 다시 받아 주세요.
    </p>
    <p v-else-if="!items.length" class="font-component text-sm text-text-muted">
      이 기록에서 더 추천할 역량이 없어요.
    </p>
    <!-- 낡은 추천(isStale)도 칩은 보여 주고 ✓·✕ 만 잠근다. -->
    <ul v-if="items.length" class="flex flex-wrap gap-x-2 gap-y-2">
      <li v-for="item in items" :key="item.id">
        <span
          v-if="item.state === 'confirmed'"
          :class="cn(CHIP, 'border-border bg-primary-600 font-semibold text-text-inverse')"
          :title="item.reason"
        >
          {{ item.competency.name }}
        </span>
        <span
          v-else-if="item.state === 'suggested'"
          :class="cn(CHIP, 'border-dashed border-primary-400 bg-surface')"
          :title="item.reason"
        >
          <span class="font-semibold text-primary-800">{{ item.competency.name }}</span>
          <button
            type="button"
            class="font-bold text-primary-600"
            :disabled="isStale || isDeciding"
            :aria-label="`${item.competency.name} 확정`"
            @click="$emit('decide', item, 'confirmed')"
          >
            ✓
          </button>
          <button
            type="button"
            class="font-bold text-text-muted"
            :disabled="isStale || isDeciding"
            :aria-label="`${item.competency.name} 제외`"
            @click="$emit('decide', item, 'excluded')"
          >
            ✕
          </button>
        </span>
        <span v-else :class="cn(CHIP, 'border-border bg-neutral-100')">
          <span class="font-semibold text-text-muted line-through">{{ item.competency.name }}</span>
        </span>
      </li>
    </ul>
    <ul v-if="items.some((i) => i.state === 'suggested') && !isStale" class="flex flex-col gap-1">
      <li
        v-for="item in items.filter((i) => i.state === 'suggested')"
        :key="item.id"
        class="font-component text-xs text-text-muted"
      >
        {{ item.competency.name }}: {{ item.reason }}
      </li>
    </ul>
    <p v-if="isDraft" class="font-component text-xs text-text-muted">
      고른 태그는 저장하면 경험에 붙어요. 저장 전에는 언제든 뺄 수 있어요.
    </p>
    <p v-else class="font-component text-xs text-text-muted">
      확정한 역량은 이 경험에 연결돼 직무 분석에 쓰여요. 확정한 태그는 되돌릴 수 없어요. 지우려면 위
      목록에서 빼고 저장해 주세요.
    </p>
  </section>
</template>
