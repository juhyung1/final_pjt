<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import type { Checkin } from '@/types/experience'
import CheckinItem from './CheckinItem.vue'

// S-08 오른쪽 체크인 카드. 저장 직후에는 직무 분석으로 가는 링크를 보여 준다.
interface Props {
  checkins: Checkin[]
  saved?: boolean
}

defineProps<Props>()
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
        <h2 class="font-heading text-title-sm font-bold text-ink">체크인</h2>
        <BaseChip>{{ checkins.length }}건</BaseChip>
        <BaseTextButton class="ml-auto" @click="$emit('add')">+ 체크인 추가</BaseTextButton>
      </div>
    </template>
    <p v-if="saved" class="text-body-sm text-ink-soft" role="status">
      체크인을 저장했어요.
      <RouterLink class="font-semibold text-primary" :to="{ name: 'Analysis' }">
        직무 분석 보기
      </RouterLink>
    </p>
    <ul v-if="checkins.length" class="flex flex-col gap-3">
      <CheckinItem
        v-for="checkin in checkins"
        :key="checkin.id"
        :checkin="checkin"
        @edit="$emit('edit', checkin)"
        @delete="$emit('delete', checkin)"
      />
    </ul>
    <div v-else class="rounded-row border border-line-card p-3.5 text-caption">
      <p class="font-bold text-ink-muted">체크인이 없을 때</p>
      <p class="text-ink-soft">1분만 남기면 분석이 더 정확해져요.</p>
    </div>
  </BaseCard>
</template>
