<script setup lang="ts">
import { COMPETENCY_LEVEL_SHORT } from '@/api/experiences'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseCloseButton from '@/components/common/BaseCloseButton.vue'
import BaseOptionGroup from '@/components/common/BaseOptionGroup.vue'
import type { CompetencyLevel, CompetencyTag } from '@/types/experience'

// 선택한 역량 태그 한 줄: 이름 칩, 수준 고르기, 빼기 버튼. 휴대폰은 이름과 빼기가 첫 줄, 수준 버튼이 둘째 줄이다.
interface Props {
  tag: CompetencyTag
  ai?: boolean // AI 추천에서 확정한 태그는 이름 앞에 작은 "AI" 표시
}

const { ai = false } = defineProps<Props>()
const level = defineModel<CompetencyLevel | null>('level', { default: null })
defineEmits<{ (e: 'remove'): void }>()
</script>

<template>
  <li
    class="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-row border border-line-card bg-surface-soft px-3.5 py-2.5"
  >
    <BaseChip class="gap-1">
      <span v-if="ai" class="text-micro font-bold text-primary-600">AI</span>{{ tag.name }}
    </BaseChip>
    <BaseOptionGroup
      v-model="level"
      class="ml-auto max-md:order-last max-md:ml-0 max-md:w-full"
      :options="COMPETENCY_LEVEL_SHORT"
      variant="mini"
      :name="`level-${tag.competencyId}`"
      :label="`${tag.name} 참여 수준`"
    />
    <BaseCloseButton
      class="max-md:ml-auto"
      :label="`${tag.name} 태그 빼기`"
      @click="$emit('remove')"
    />
  </li>
</template>
