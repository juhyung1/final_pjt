<script setup lang="ts">
import { ref } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { cn } from '@/utils/cn'
import type { CompareChip, CompareItem, CompareRole } from '@/types/jobCompare'
import CompareEvidenceChips from './CompareEvidenceChips.vue'

// 관점 하나(하는 일·필요한 역량·공고가 요구하는 것). 직무마다 AI가 쓴 한 문장과 근거 칩을 나란히 둔다.
// 좁은 화면(360px)에서는 두 직무를 위아래로 쌓는다.
interface Props {
  item: CompareItem
  roles: { a: CompareRole; b: CompareRole }
}

defineProps<Props>()
const isOpen = ref(false) // 처음에는 두 줄만. 전체 문장과 원문 근거는 눌러서 본다(12/23)
defineEmits<{ (e: 'open', chip: CompareChip): void }>()
</script>

<template>
  <BaseCard :title="item.label" gap="md">
    <div class="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6">
      <section
        v-for="key in ['a', 'b'] as const"
        :key="key"
        class="flex min-w-0 flex-col gap-2.5"
        :aria-label="`${roles[key].name} ${item.label}`"
      >
        <h3 class="text-xs font-semibold text-primary-600">{{ roles[key].name }}</h3>
        <p
          v-if="item[key].text"
          :class="cn('text-body-md break-words text-ink', !isOpen && 'line-clamp-2')"
        >
          {{ item[key].text }}
        </p>
        <p v-else class="text-sm text-ink-muted">정리된 문장이 없어요.</p>
        <CompareEvidenceChips
          v-if="isOpen"
          :chips="item[key].chips"
          @open="$emit('open', $event)"
        />
      </section>
    </div>
    <button
      type="button"
      class="self-start rounded-sm text-sm font-semibold text-primary-600 hover:underline"
      :aria-expanded="isOpen"
      :aria-label="`${item.label} ${isOpen ? '접기' : '전체와 근거 보기'}`"
      @click="isOpen = !isOpen"
    >
      {{ isOpen ? '접기' : '전체와 근거 보기' }}
    </button>
  </BaseCard>
</template>
