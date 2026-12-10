<script setup lang="ts">
import { evidenceTypeLabel } from '@/api/jobCompare'
import type { CompareChip } from '@/types/jobCompare'

// 문장 아래의 근거 칩. 누르면 원문을 연다(부모가 CompareEvidenceModal 로 보여 준다).
// 칩은 evidence 맵에서 찾은 근거만 온다(api/jobCompare.ts 가 거른다).
interface Props {
  chips: CompareChip[]
}

defineProps<Props>()
defineEmits<{ (e: 'open', chip: CompareChip): void }>()
</script>

<template>
  <ul v-if="chips.length" class="flex flex-wrap gap-1.5" aria-label="근거">
    <li v-for="chip in chips" :key="chip.id" class="max-w-full">
      <button
        type="button"
        class="max-w-full cursor-pointer rounded-chip bg-neutral-100 px-2.5 py-1 text-left text-xs font-semibold break-words text-neutral-700 transition-colors duration-fast ease-out-soft hover:bg-primary-50 hover:text-primary-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        :aria-label="`${evidenceTypeLabel(chip.type)} 원문 보기: ${chip.title}`"
        @click="$emit('open', chip)"
      >
        {{ chip.title }}
      </button>
    </li>
  </ul>
</template>
