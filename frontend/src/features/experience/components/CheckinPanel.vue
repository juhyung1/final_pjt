<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import type { Checkin } from '@/types/experience'
import { ANALYSIS_NEEDS_HINT } from '@/utils/analysisRules'
import CheckinItem from './CheckinItem.vue'

// S-08 오른쪽 체크아웃 카드. 저장 직후에는 직무 분석으로 가는 링크를 보여 준다.
interface Props {
  checkins: Checkin[]
  saved?: boolean
  fromAnalysis?: boolean // S-11 근거 패널에서 왔으면 "분석으로 돌아가기"를 보여 준다
  isNew?: (id: number) => boolean // 방금 만든 체크아웃인지(줄 강조)
}

const { isNew = () => false } = defineProps<Props>()
defineEmits<{
  (e: 'add'): void
  (e: 'edit', checkin: Checkin): void
  (e: 'delete', checkin: Checkin): void
}>()
</script>

<template>
  <BaseCard>
    <template #header>
      <div class="flex items-center gap-2">
        <h2 class="font-heading text-title-sm text-ink">체크아웃</h2>
        <BaseChip>{{ checkins.length }}건</BaseChip>
        <BaseTextButton class="ml-auto" @click="$emit('add')">+ 체크아웃 추가</BaseTextButton>
      </div>
    </template>
    <p v-if="saved" class="text-sm text-ink-soft" role="status">
      체크아웃을 저장했어요.
      <RouterLink class="font-semibold text-primary-600" :to="{ name: 'Analysis' }">
        직무 분석 보기
      </RouterLink>
      <span class="mt-1 block text-xs text-ink-muted">{{ ANALYSIS_NEEDS_HINT }}</span>
    </p>
    <TransitionGroup v-if="checkins.length" tag="ul" name="rise" class="flex flex-col gap-3">
      <CheckinItem
        v-for="checkin in checkins"
        :key="checkin.id"
        :checkin="checkin"
        :is-new="isNew(checkin.id)"
        @edit="$emit('edit', checkin)"
        @delete="$emit('delete', checkin)"
      />
    </TransitionGroup>
    <div v-else class="flex flex-col gap-1.5 rounded-row border border-line-soft p-3.5 text-xs">
      <p class="font-bold text-ink-muted">아직 체크아웃이 없어요.</p>
      <p class="text-ink-soft">
        관련 직무와 다시 하고 싶은 정도를 남기면 직무 분석 점수에 반영돼요.
      </p>
    </div>
    <div v-if="fromAnalysis" class="flex justify-end">
      <BaseButton variant="secondary" size="sm" :to="{ name: 'Analysis' }">
        분석으로 돌아가기
      </BaseButton>
    </div>
  </BaseCard>
</template>
