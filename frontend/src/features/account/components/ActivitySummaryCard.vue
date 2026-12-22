<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import type { ActivitySummary } from '../composables/useActivitySummary'

// 마이페이지 "활동 요약"(Figma S-03): 큰 숫자 + 작은 이름 타일 넷(경험 기록·체크아웃·완료한 실험·관심 공고).
interface Props {
  summary: ActivitySummary
}

defineProps<Props>()
const LABELS: [keyof ActivitySummary, string][] = [
  ['experiences', '경험 기록'],
  ['checkins', '체크아웃'],
  ['completedExperiments', '완료한 실험'],
  ['scraps', '관심 공고'],
]
</script>

<template>
  <BaseCard radius="lg" gap="md" title="활동 요약">
    <dl class="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
      <div
        v-for="[key, label] in LABELS"
        :key="key"
        class="flex flex-col gap-1.5 rounded-lg bg-bg px-3.5 py-3"
      >
        <dd class="font-heading text-xl text-ink">{{ summary[key] ?? '-' }}</dd>
        <dt class="text-xs text-ink-soft">{{ label }}</dt>
      </div>
    </dl>
  </BaseCard>
</template>
