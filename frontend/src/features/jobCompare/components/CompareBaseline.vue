<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import { BASELINE_EMPTY_NOTE } from '@/api/jobCompare'
import type { CompareChip, JobCompare } from '@/types/jobCompare'
import CompareEvidenceChips from './CompareEvidenceChips.vue'

// "신입 기준선": 직무마다 서버가 정해 둔 기준선 항목이다. AI가 쓴 글이 아니라 칩(근거)만 보여 준다.
interface Props {
  baseline: JobCompare['baseline']
  roles: JobCompare['roles']
}

defineProps<Props>()
defineEmits<{ (e: 'open', chip: CompareChip): void }>()
</script>

<template>
  <BaseCard :title="baseline.label" gap="md">
    <p class="text-sm text-ink-soft">
      신입이 갖추면 좋은 항목이에요. 서버가 정해 둔 기준이고, AI가 쓴 글이 아니에요.
    </p>
    <div class="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6">
      <section
        v-for="key in ['a', 'b'] as const"
        :key="key"
        class="flex min-w-0 flex-col gap-2.5"
        :aria-label="`${roles[key].name} ${baseline.label}`"
      >
        <h3 class="text-xs font-semibold text-primary-600">{{ roles[key].name }}</h3>
        <CompareEvidenceChips
          v-if="baseline[key].length"
          :chips="baseline[key]"
          plain
          @open="$emit('open', $event)"
        />
        <p v-else class="text-sm text-ink-muted">{{ BASELINE_EMPTY_NOTE }}</p>
      </section>
    </div>
  </BaseCard>
</template>
