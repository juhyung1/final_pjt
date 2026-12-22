<script setup lang="ts">
import { computed } from 'vue'
import { daysLeft } from '@/api/postings'
import { scheduleTypeLabel, timeLabel } from '@/api/schedules'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import type { Schedule } from '@/types/schedule'

// S-34 일정 한 줄(카드, 안쪽 16): 왼쪽 날짜 칸("12월 / 21") · 종류 칩 + D-n · 제목 · "18:00 · 메모". 수정·삭제는 오른쪽 글자 버튼이다.
interface Props {
  item: Schedule
  past?: boolean
  isNew?: boolean // 방금 만든 일정이면 바탕이 1초 동안 연한 파랑에서 돌아온다
}

const { item, past = false, isNew = false } = defineProps<Props>()
defineEmits<{ (e: 'edit', item: Schedule): void; (e: 'remove', item: Schedule): void }>()

const TONES = { DEADLINE: 'danger', INTERVIEW: 'notice' } as const
const tone = computed(() => TONES[item.type as keyof typeof TONES] ?? 'primary')
const [, month, day] = item.scheduleDate.split('-')
const left = computed(() => daysLeft(item.scheduleDate))
const sub = computed(() =>
  [
    timeLabel(item.scheduleTime),
    item.memo || (item.postingTitle ? `공고 · ${item.postingTitle}` : ''),
  ]
    .filter(Boolean)
    .join(' · '),
)
</script>

<template>
  <article
    :class="[
      'flex items-center gap-4 rounded-lg border border-line-card bg-surface p-4',
      past && 'opacity-70',
      isNew && 'animate-highlight',
    ]"
  >
    <div class="flex w-14 shrink-0 flex-col items-center">
      <span class="text-xs text-text-muted">{{ Number(month) }}월</span>
      <span class="font-heading text-xl text-ink">{{ Number(day) }}</span>
    </div>
    <div class="flex min-w-0 flex-1 flex-col gap-1">
      <p class="flex items-center gap-2">
        <BaseChip :tone="tone" shape="pill">{{ scheduleTypeLabel(item.type) }}</BaseChip>
        <span v-if="!past && left !== null" class="text-xs font-semibold text-text-muted">
          {{ left === 0 ? 'D-day' : `D-${left}` }}
        </span>
      </p>
      <h3 class="font-heading text-md break-words text-ink">
        <RouterLink
          v-if="item.postingId || item.livePostingId"
          class="text-ink no-underline"
          :to="
            item.postingId ? `/postings/${item.postingId}` : `/postings/live/${item.livePostingId}`
          "
        >
          {{ item.title }}
        </RouterLink>
        <template v-else>{{ item.title }}</template>
      </h3>
      <p class="text-xs break-words text-text-muted">{{ sub }}</p>
    </div>
    <div class="flex shrink-0 flex-col items-end gap-1">
      <BaseTextButton size="sm" @click="$emit('edit', item)">수정</BaseTextButton>
      <BaseTextButton size="sm" tone="danger" @click="$emit('remove', item)">삭제</BaseTextButton>
    </div>
  </article>
</template>
