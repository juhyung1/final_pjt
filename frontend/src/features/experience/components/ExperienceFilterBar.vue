<script setup lang="ts">
import { EXPERIENCE_TYPES } from '@/api/experiences'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import type { CompetencyOption } from '@/types/experience'
import type { ExperienceFilters } from '../types/list'

// S-06 필터. 값이 바뀌면 apply 를 보내 부모가 주소를 바꾸게 한다.
interface Props {
  competencyOptions: CompetencyOption[]
  rangeError: string
  hasFilter: boolean
}

defineProps<Props>()
defineEmits<{ (e: 'apply'): void; (e: 'reset'): void }>()
const filters = defineModel<ExperienceFilters>({ required: true })
</script>

<template>
  <form
    class="flex flex-wrap items-end gap-3 rounded-lg border border-line-card bg-white p-4.5"
    role="search"
    aria-label="경험 기록 필터"
    @submit.prevent
  >
    <div class="grid min-w-0 flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <BaseInput
        v-model="filters.from"
        label="기간 시작"
        type="date"
        :error="rangeError"
        @change="$emit('apply')"
      />
      <BaseInput v-model="filters.to" label="기간 끝" type="date" @change="$emit('apply')" />
      <BaseSelect v-model="filters.type" label="종류" @change="$emit('apply')">
        <option value="">전체</option>
        <option v-for="t in EXPERIENCE_TYPES" :key="t.value" :value="t.value">
          {{ t.label }}
        </option>
      </BaseSelect>
      <BaseSelect v-model="filters.competencyId" label="역량" @change="$emit('apply')">
        <option value="">전체</option>
        <option v-for="c in competencyOptions" :key="c.id" :value="String(c.id)">
          {{ c.name }}
        </option>
      </BaseSelect>
    </div>
    <BaseButton variant="ghost" size="frame" :aria-disabled="!hasFilter" @click="$emit('reset')">
      필터 초기화
    </BaseButton>
  </form>
</template>
