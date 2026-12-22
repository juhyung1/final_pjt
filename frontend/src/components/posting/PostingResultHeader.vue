<script setup lang="ts">
import { POSTING_SORTS } from '@/api/postings'
import BaseAppliedFilters from '@/components/common/BaseAppliedFilters.vue'
import BaseNumberRoll from '@/components/common/BaseNumberRoll.vue'
import BaseToggleGroup from '@/components/common/BaseToggleGroup.vue'
import type { ConditionChip } from '@/features/posting/postingView'
import type { Option } from '@/types/common'
import type { PostingSortValue } from '@/types/posting'

// S-19 결과 머리 줄: "57건" + 지금 조건 칩 + 오른쪽 "정렬" 토글(마감 임박순·최신순·추천순). 추천순은 회원만 쓴다.
interface Props {
  total: number | null
  chips: ConditionChip[]
  sort: PostingSortValue
  isLoggedIn: boolean
  /** 고를 수 있는 정렬이 다를 때(실시간 공공기관 탭은 추천순이 없다) 넘긴다. */
  sortOptions?: Option<PostingSortValue>[]
}

const { isLoggedIn, sortOptions } = defineProps<Props>()
defineEmits<{
  (e: 'sort', value: PostingSortValue): void
  (e: 'remove-chip', key: string): void
  (e: 'clear-chips'): void
}>()

const options: Option<PostingSortValue>[] =
  sortOptions ??
  POSTING_SORTS.map((s) => ({
    value: s.value,
    label: s.label,
    disabled: Boolean(s.memberOnly) && !isLoggedIn,
  }))
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-2.5 gap-y-2">
    <p v-if="total !== null" class="font-heading text-title-sm text-ink" aria-live="polite">
      <BaseNumberRoll :value="total" />건
    </p>
    <BaseAppliedFilters
      :chips="chips"
      @remove="$emit('remove-chip', $event)"
      @clear="$emit('clear-chips')"
    />
    <div class="ml-auto flex items-center gap-3">
      <span class="text-label font-semibold text-ink-soft">정렬</span>
      <BaseToggleGroup
        label="정렬"
        size="sm"
        :options="options"
        :model-value="sort"
        @update:model-value="$emit('sort', $event)"
      />
    </div>
  </div>
</template>
