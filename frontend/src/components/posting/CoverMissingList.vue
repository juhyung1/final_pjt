<script setup lang="ts">
import { computed } from 'vue'
import { REQUIREMENT_TYPES } from '@/api/postings'
import BaseCard from '@/components/common/BaseCard.vue'
import { missingInText } from '@/features/posting/coverReviewFlow'
import type { CoverMissing } from '@/types/cover'

// 공고 요구 중 지금 글에 이름이 나오지 않는 것. 글 아래에 가로로 늘어놓는다.
interface Props {
  missing: CoverMissing[]
  text: string
}

const { missing, text } = defineProps<Props>()
const lacking = computed(() => missingInText(missing, text))
const typeLabel = (type: string) => REQUIREMENT_TYPES.find((t) => t.value === type)?.label ?? ''
</script>

<template>
  <BaseCard v-if="lacking.length" padding="md" gap="tight">
    <h2 class="text-sm font-semibold text-ink">
      공고 요구 중 글에 없는 것
      <span class="text-xs font-normal text-ink-muted">지금 문항의 글 기준</span>
    </h2>
    <ul class="flex flex-wrap gap-x-5 gap-y-1.5">
      <li v-for="m in lacking" :key="m.requirementId" class="flex gap-1.5 text-sm text-ink">
        <span
          :class="[
            'shrink-0 font-semibold',
            m.requirementType === 'REQUIRED' ? 'text-danger-600' : 'text-ink-muted',
          ]"
          >{{ typeLabel(m.requirementType) }}</span
        >
        <span class="min-w-0 break-words">{{ m.name }}</span>
      </li>
    </ul>
  </BaseCard>
</template>
