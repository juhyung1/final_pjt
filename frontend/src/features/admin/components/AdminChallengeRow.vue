<script setup lang="ts">
import { periodLabel } from '@/api/challenges'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import type { RawChallengeSummary } from '@/types/challenge'

// A-03 목록의 챌린지 한 줄: 썸네일·제목(상세 링크)·기간 상태·직무·기간·목표와 삭제 버튼.
interface Props {
  item: RawChallengeSummary
}

defineProps<Props>()
defineEmits<{ (e: 'delete', item: RawChallengeSummary): void }>()
</script>

<template>
  <div class="flex items-center gap-3 rounded-row border border-line bg-white p-3">
    <img
      v-if="item.imageUrl"
      class="h-12 w-16 flex-none rounded-control object-cover"
      :src="item.imageUrl"
      alt=""
    />
    <div
      v-else
      class="h-12 w-16 flex-none rounded-control bg-chip-neutral"
      aria-hidden="true"
    ></div>
    <div class="min-w-0 flex-1">
      <RouterLink
        class="font-medium text-ink"
        :to="{ name: 'ChallengeDetail', params: { id: item.id } }"
      >
        {{ item.title }}
      </RouterLink>
      <p class="mt-1 text-sm text-ink-muted">
        <BaseChip class="mr-1" :tone="item.period === 'ONGOING' ? 'primary' : 'neutral'">
          {{ periodLabel(item.period) }}
        </BaseChip>
        {{ item.jobRoleName }} · {{ item.startDate }} ~ {{ item.endDate }} · 목표
        {{ item.targetCount }}회
      </p>
    </div>
    <BaseButton variant="danger" size="sm" @click="$emit('delete', item)">삭제</BaseButton>
  </div>
</template>
