<script setup lang="ts">
import BaseChip from './BaseChip.vue'
import BaseTextButton from './BaseTextButton.vue'

// 목록 위에 지금 적용한 조건을 칩으로 보여 준다. 칩의 × 는 그 조건만 빼고(remove), "전체 해제"는 모두 뺀다(clear).
// 조건이 없으면 아무것도 그리지 않는다. 값은 호출하는 쪽의 주소 쿼리(useQueryState 등)가 진짜라서 여기는 알리기만 한다.
// 모바일(768 미만)에서는 × 둘레 ::before 로 누르는 영역만 44×44 로 넓히고, 윗줄·아랫줄 × 가 겹치지 않게 줄 간격을 벌린다.
// "전체 해제"의 넓힌 영역과 겹치는 곳은 × 가 눌리게 z-10 을 준다(실수로 모두 지우지 않게).
export interface AppliedFilter {
  key: string
  text: string
}

interface Props {
  chips: AppliedFilter[]
}

defineProps<Props>()
defineEmits<{ (e: 'remove', key: string): void; (e: 'clear'): void }>()
</script>

<template>
  <div
    v-if="chips.length"
    class="flex flex-wrap items-center gap-x-2 gap-y-1.5 max-md:gap-y-4"
    role="group"
    aria-label="적용한 조건"
  >
    <BaseChip v-for="chip in chips" :key="chip.key" tone="neutral" actions class="animate-fade-in gap-1">
      <span class="min-w-0 truncate">{{ chip.text }}</span>
      <button
        type="button"
        class="relative z-10 flex size-5 items-center justify-center rounded-sm text-ink-soft before:absolute before:-inset-3 hover:bg-neutral-200 md:before:hidden"
        :aria-label="`${chip.text} 조건 빼기`"
        @click="$emit('remove', chip.key)"
      >
        ×
      </button>
    </BaseChip>
    <BaseTextButton v-if="chips.length > 1" @click="$emit('clear')">전체 해제</BaseTextButton>
  </div>
</template>
