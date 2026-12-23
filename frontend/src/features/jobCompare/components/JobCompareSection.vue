<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import LoadError from '@/components/record/LoadError.vue'
import type { JobRole } from '@/types/jobRole'
import { useComparePair } from '../composables/useComparePair'
import { useRequirementCompare } from '../composables/useRequirementCompare'
import JobCompareAi from './JobCompareAi.vue'
import JobCompareChart from './JobCompareChart.vue'

// 직무 목록 아래의 "직무 비교"(12/23): 직무 두 개 고르기 → 그래프 → AI 정리.
interface Props {
  roles: JobRole[]
}

const { roles } = defineProps<Props>()
const { pair, pick } = useComparePair(() => roles)
const { stats, loading, error, load } = useRequirementCompare(() => pair.value)
const SIDES = [
  { key: 'a', other: 'b', label: '첫 번째 직무' },
  { key: 'b', other: 'a', label: '두 번째 직무' },
] as const
</script>

<template>
  <BaseCard v-if="pair" id="compare" title="직무 비교" gap="loose" class="scroll-mt-24">
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <BaseSelect
        v-for="side in SIDES"
        :key="side.key"
        :model-value="pair[side.key]"
        :label="side.label"
        @update:model-value="pick(side.key, Number($event))"
      >
        <option
          v-for="role in roles"
          :key="role.id"
          :value="role.id"
          :disabled="role.id === pair[side.other]"
        >
          {{ role.name }}
        </option>
      </BaseSelect>
    </div>
    <BaseSkeletonArea v-if="loading && !stats">
      <BaseSkeleton size-class="h-221 w-full lg:h-137" />
    </BaseSkeletonArea>
    <LoadError v-else-if="error" :message="error.message" :request-id="error.requestId">
      <BaseButton variant="secondary" size="sm" @click="load">다시 시도</BaseButton>
    </LoadError>
    <JobCompareChart v-else-if="stats" :a="stats.a" :b="stats.b" />
    <div class="border-t border-line-soft pt-5">
      <JobCompareAi :pair="pair" />
    </div>
  </BaseCard>
</template>
