<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import { cn } from '@/utils/cn'
import type { HighlightPart } from '@/features/posting/coverReviewFlow'
import type { CoverSuggestion } from '@/types/cover'

// 자소서 첨삭 1단계: 내 글에서 고칠 문장을 형광펜으로 칠하고, 누르면 옆(좁은 화면은 아래)에 제안을 연다.
interface Props {
  parts: HighlightPart[]
  suggestions: CoverSuggestion[]
  activeIndex: number | null
  message: string
  /** 본문에서 칠하지 못한 제안 번호 */
  unplaced: number[]
  pendingCount: number
}

defineProps<Props>()
defineEmits<{
  (e: 'open', index: number | null): void
  (e: 'apply'): void
  (e: 'dismiss'): void
  (e: 'next'): void
}>()
</script>

<template>
  <div class="flex flex-col gap-4">
    <p class="text-sm text-text-muted">
      노랗게 칠한 문장을 누르면 고칠 제안이 열려요. 남은 제안 {{ pendingCount }}건
    </p>
    <div class="flex flex-col gap-4 lg:flex-row lg:items-start">
      <p
        class="min-w-0 flex-1 rounded-row bg-neutral-50 p-4 text-sm leading-7 break-words whitespace-pre-wrap text-ink"
        aria-label="내 글"
      >
        <template v-for="(part, i) in parts" :key="i"
          ><button
            v-if="part.index !== null"
            type="button"
            :aria-label="`제안 ${part.index + 1}: ${part.text}`"
            :aria-expanded="activeIndex === part.index"
            :class="
              cn(
                'cursor-pointer border-b-2 border-amber-400 bg-amber-50 px-0.5 text-left font-body text-inherit',
                'focus-visible:outline-2 focus-visible:outline-primary-600',
                activeIndex === part.index && 'bg-amber-400/40',
              )
            "
            @click="$emit('open', part.index)"
            >{{ part.text }}</button
          ><template v-else>{{ part.text }}</template></template
        >
      </p>

      <aside class="flex w-full flex-col gap-2 lg:w-80" aria-live="polite" aria-label="제안 내용">
        <div
          v-if="activeIndex !== null && suggestions[activeIndex]"
          class="flex flex-col items-start gap-2 rounded-row border border-neutral-200 p-4"
        >
          <BaseChip tone="primary" shape="pill">제안 {{ activeIndex + 1 }}</BaseChip>
          <blockquote class="m-0 border-l-3 border-amber-400 pl-3 text-sm break-words text-ink">
            {{ suggestions[activeIndex]!.quote }}
          </blockquote>
          <p class="text-sm break-words whitespace-pre-wrap text-ink">
            {{ suggestions[activeIndex]!.text }}
          </p>
          <p v-if="message" role="alert" class="text-sm text-danger-600">{{ message }}</p>
          <div class="flex items-center gap-2">
            <BaseButton size="sm" :disabled="!!message" @click="$emit('apply')">적용</BaseButton>
            <BaseButton variant="ghost" size="sm" @click="$emit('dismiss')">무시</BaseButton>
          </div>
        </div>
        <p v-else class="text-sm text-text-muted">
          형광펜 문장을 누르면 제안이 여기에 나와요.
        </p>

        <div v-if="unplaced.length" class="flex flex-col gap-2">
          <p class="text-xs text-text-muted">본문에서 찾을 수 없는 제안 (본문이 바뀌었어요)</p>
          <div
            v-for="i in unplaced"
            :key="i"
            class="flex flex-col gap-1 rounded-row bg-chip-neutral p-3 text-sm text-ink"
          >
            <span class="break-words">{{ suggestions[i]!.quote || suggestions[i]!.text }}</span>
            <span class="text-xs text-danger-600">본문이 바뀌어서 적용할 수 없어요</span>
            <BaseButton
              variant="ghost"
              size="sm"
              class="self-start"
              @click="$emit('open', i)"
              >무시하려면 열기</BaseButton
            >
          </div>
        </div>
      </aside>
    </div>
    <div class="flex">
      <BaseButton @click="$emit('next')">전·후 비교하기</BaseButton>
    </div>
  </div>
</template>
