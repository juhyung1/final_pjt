<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import type { useCoverGuide } from '@/features/posting/composables/useCoverGuide'
import { cn } from '@/utils/cn'

// 글의 구조: 문항 유형에 맞는 항목이 글에 있는지 글 아래에 가로로 펼쳐 보인다. 모자란 항목을 누르면 오른쪽 칸에 그 질문이 열린다.
interface Props {
  guide: ReturnType<typeof useCoverGuide>
}

const { guide } = defineProps<Props>()
defineEmits<{ (e: 'open', key: string): void }>()
const { checks, lacking, current, questionType, material, filled } = guide

const LOOK = {
  GOOD: { label: '있음', tone: 'success' },
  WEAK: { label: '약함', tone: 'notice' },
  MISSING: { label: '없음', tone: 'danger' },
  ANSWERED: { label: '답함', tone: 'primary' },
} as const
const rows = computed(() =>
  checks.value.map((c) => ({
    ...c,
    isLacking: c.status !== 'GOOD',
    look: LOOK[filled.value.some((a) => a.key === c.key) ? 'ANSWERED' : c.status],
  })),
)
</script>

<template>
  <BaseCard padding="md" as="section" aria-label="글의 구조">
    <header class="flex flex-wrap items-center gap-x-3 gap-y-1">
      <h2 class="text-title-sm font-semibold text-ink">글의 구조</h2>
      <BaseChip v-if="questionType" tone="neutral">{{ questionType }} 문항</BaseChip>
      <p class="text-sm text-ink-soft">
        {{
          lacking.length
            ? `${checks.length}개 중 ${lacking.length}개를 보완하면 좋아요. 아는 것만 답해도 돼요.`
            : '필요한 내용이 모두 있어요.'
        }}
      </p>
    </header>
    <ul class="grid grid-cols-2 gap-2 md:grid-cols-3">
      <li v-for="row in rows" :key="row.key">
        <component
          :is="row.isLacking ? 'button' : 'div'"
          :type="row.isLacking ? 'button' : undefined"
          :aria-current="row.isLacking && row.key === current?.key ? 'step' : undefined"
          :class="
            cn(
              'flex h-full min-h-11 w-full flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-md border border-line-soft px-3 py-2 text-left text-sm text-ink',
              row.isLacking && 'hover:border-primary-600',
              row.isLacking && row.key === current?.key && 'border-primary-600 font-semibold',
            )
          "
          @click="row.isLacking && $emit('open', row.key)"
        >
          {{ row.label }}
          <BaseChip :tone="row.look.tone">{{ row.look.label }}</BaseChip>
        </component>
      </li>
    </ul>
    <p v-if="material" class="text-sm break-words text-ink-soft">
      이 문항에는
      <RouterLink
        class="font-semibold text-primary-600"
        :to="{ name: 'ExperienceDetail', params: { id: material.experience.id } }"
        >{{ material.experience.name }}</RouterLink
      >
      경험이 더 어울려요. {{ material.reason }}
    </p>
    <p class="text-xs text-ink-muted">
      Yale 커리어센터, 미국 국립기록관리청, 고용24가 공개한 작성 안내를 참고한 기준이에요.
    </p>
  </BaseCard>
</template>
