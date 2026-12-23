<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { cn } from '@/utils/cn'

// S-13 실험 현황(12/24 사용자 결정: 월별 막대 대신): 가로 띠 하나를 상태별 개수만큼 나누고 아래에 개수를 적는다.
// 위의 상태 탭과 같은 건수를 써서 숫자가 어긋나지 않는다. 탭을 고르면 그 상태의 칸만 진하게 남는다.
interface Props {
  /** 상태별 건수. 빈 문자열은 전체 */
  counts: Record<string, number | null>
  /** 고른 상태 탭. 전체는 빈 문자열 */
  selected: string
}

const { counts, selected } = defineProps<Props>()

const PARTS = [
  { value: 'COMPLETED', label: '완료', color: 'bg-primary-600' },
  { value: 'IN_PROGRESS', label: '진행 중', color: 'bg-primary-300' },
  { value: 'PLANNED', label: '계획', color: 'bg-neutral-200' },
  { value: 'STOPPED', label: '중단', color: 'bg-neutral-500' },
]
const parts = computed(() => PARTS.map((part) => ({ ...part, count: counts[part.value] ?? 0 })))
const isDimmed = (value: string) => selected !== '' && selected !== value
</script>

<template>
  <BaseCard as="section" padding="sm" aria-label="실험 현황">
    <div class="flex items-baseline justify-between gap-2">
      <h2 class="font-heading text-title-sm text-ink">실험 현황</h2>
      <span class="text-xs text-ink-muted tabular-nums">전체 {{ counts[''] }}개</span>
    </div>
    <div
      class="flex h-4 origin-left animate-bar-grow gap-0.5 overflow-hidden rounded-full motion-reduce:animate-none"
      aria-hidden="true"
      data-testid="status-strip"
    >
      <span
        v-for="part in parts.filter((item) => item.count > 0)"
        :key="part.value"
        :class="
          cn(
            'min-w-1 transition-opacity duration-fast ease-out-soft',
            part.color,
            isDimmed(part.value) && 'opacity-30',
          )
        "
        :style="{ flex: `${part.count} 0 0` }"
      />
    </div>
    <dl class="m-0 flex flex-col gap-2">
      <div
        v-for="part in parts"
        :key="part.value"
        :class="
          cn(
            'flex items-center gap-2 text-sm transition-opacity duration-fast ease-out-soft',
            isDimmed(part.value) && 'opacity-60',
          )
        "
      >
        <span :class="cn('size-2.5 shrink-0 rounded-sm', part.color)" aria-hidden="true" />
        <dt class="text-ink-soft">{{ part.label }}</dt>
        <dd class="m-0 ml-auto font-component font-medium text-ink tabular-nums">
          {{ part.count }}개
        </dd>
      </div>
    </dl>
  </BaseCard>
</template>
