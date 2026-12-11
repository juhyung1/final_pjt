<script setup lang="ts">
import { evidenceTypeLabel } from '@/api/jobCompare'
import { cn } from '@/utils/cn'
import type { CompareChip } from '@/types/jobCompare'

// 문장 아래의 근거 칩. 누르면 원문을 연다(부모가 CompareEvidenceModal 로 보여 준다).
// 칩은 evidence 맵에서 찾은 근거만 온다(api/jobCompare.ts 가 거른다). 기준선 항목은 다른 톤과 "기준선" 접두어로 직무 표준과 구분한다.
// 누르는 영역은 min-h-9(36px) 이상이다.
interface Props {
  chips: CompareChip[]
  /** true 면 종류 표시("기준선")를 붙이지 않는다. 기준선 카드처럼 칩이 모두 한 종류일 때 쓴다. */
  plain?: boolean
}

defineProps<Props>()
defineEmits<{ (e: 'open', chip: CompareChip): void }>()
</script>

<template>
  <ul v-if="chips.length" class="flex flex-wrap gap-1.5" aria-label="근거">
    <li v-for="chip in chips" :key="chip.id" class="max-w-full">
      <button
        type="button"
        :class="
          cn(
            'inline-flex min-h-9 max-w-full cursor-pointer items-center rounded-chip px-3 py-1.5 text-left text-xs font-semibold break-words transition-colors duration-fast ease-out-soft hover:bg-primary-50 hover:text-primary-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
            chip.type === 'BASE' && !plain
              ? 'bg-primary-50 text-primary-800'
              : 'bg-neutral-100 text-neutral-700',
          )
        "
        :aria-label="`${evidenceTypeLabel(chip.type)} 원문 보기: ${chip.title}`"
        @click="$emit('open', chip)"
      >
        <span v-if="chip.type === 'BASE' && !plain" class="mr-1 font-bold">기준선 ·</span>
        {{ chip.title }}
      </button>
    </li>
  </ul>
</template>
