<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import { scheduleTypeLabel, timeLabel } from '@/api/schedules'
import type { Schedule } from '@/types/schedule'

// 일정 한 건. 종류 칩·시각·제목·연결한 공고·메모와 수정·삭제 버튼.
interface Props {
  item: Schedule
}

const { item } = defineProps<Props>()
defineEmits<{ (e: 'edit', item: Schedule): void; (e: 'remove', item: Schedule): void }>()

// 종류별 칩 색. 공고 마감은 노랑, 면접은 파랑, 기타는 회색.
const TYPE_TONES = { DEADLINE: 'notice', INTERVIEW: 'primary' } as const

function toneOf(type: string): 'notice' | 'primary' | 'neutral' {
  if (type === 'DEADLINE' || type === 'INTERVIEW') return TYPE_TONES[type]
  return 'neutral'
}
</script>

<template>
  <BaseCard>
    <p class="flex flex-wrap items-center gap-x-3 gap-y-1 text-body-sm text-ink-muted">
      <BaseChip :tone="toneOf(item.type)">{{ scheduleTypeLabel(item.type) }}</BaseChip>
      <span>{{ timeLabel(item.scheduleTime) }}</span>
    </p>
    <h4 class="text-body-lg font-semibold wrap-anywhere text-ink">{{ item.title }}</h4>
    <p v-if="item.postingId" class="text-body-sm wrap-anywhere text-ink-muted">
      연결한 공고
      <RouterLink class="font-semibold text-primary" :to="`/postings/${item.postingId}`">
        {{ item.postingTitle || '공고 보기' }}
      </RouterLink>
    </p>
    <p v-if="item.memo" class="text-body-sm wrap-anywhere whitespace-pre-wrap text-ink">
      {{ item.memo }}
    </p>
    <div class="flex flex-wrap gap-2">
      <BaseButton variant="secondary" size="sm" @click="$emit('edit', item)">수정</BaseButton>
      <BaseButton variant="secondary" size="sm" @click="$emit('remove', item)">삭제</BaseButton>
    </div>
  </BaseCard>
</template>
