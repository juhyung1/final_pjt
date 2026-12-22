<script setup lang="ts">
import { ref } from 'vue'
import { EXPERIENCE_TYPES } from '@/api/experiences'
import BaseDateInput from '@/components/common/BaseDateInput.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseDatePresets from '@/components/common/BaseDatePresets.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import { seoulToday } from '@/api/challengeStreak'
import type { CompetencyOption } from '@/types/experience'
import { EXPERIENCE_MIN_DATE } from '@/utils/experiencePeriod'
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
// 달력에서 고를 수 있는 날짜는 작성 폼과 같은 2000-01-01 ~ 오늘(서울 기준)이다. 직접 친 값은 부모의 rangeError 가 막는다.
const today = seoulToday()
// 날짜 칸에 치다 만 글자는 값이 '' 라 초기화해도 값이 안 바뀐다. key 를 바꿔 칸을 새로 그려 글자까지 비운다.
const resetCount = ref(0)
</script>

<template>
  <BaseCard
    as="form"
    padding="sm"
    gap="tight"
    role="search"
    aria-label="경험 기록 필터"
    @submit.prevent
  >
    <!-- 기간 오류 문구는 행 밖(아래)에 둔다. 입력칸 아래에 붙이면 행이 커져 items-end 인 초기화 버튼이 입력칸에서 떨어진다. -->
    <div class="flex flex-wrap items-end gap-3">
      <div class="grid min-w-0 flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <BaseDateInput
          :key="`from-${resetCount}`"
          v-model="filters.from"
          label="기간 시작"
          :min="EXPERIENCE_MIN_DATE"
          :max="today"
          :invalid="Boolean(rangeError)"
          :aria-describedby="rangeError ? 'experience-range-error' : undefined"
          @change="$emit('apply')"
        />
        <BaseDateInput
          :key="`to-${resetCount}`"
          v-model="filters.to"
          label="기간 끝"
          :min="filters.from || EXPERIENCE_MIN_DATE"
          :max="today"
          :invalid="Boolean(rangeError)"
          :aria-describedby="rangeError ? 'experience-range-error' : undefined"
          @change="$emit('apply')"
        />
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
      <BaseButton
        variant="ghost"
        :aria-disabled="!hasFilter"
        @click="
          () => {
            resetCount++
            $emit('reset')
          }
        "
      >
        필터 초기화
      </BaseButton>
    </div>
    <BaseDatePresets
      kind="range"
      label="기간 빠른 선택"
      :max-date="today"
      @pick="
        (from, to) => {
          filters.from = from
          filters.to = to
          $emit('apply')
        }
      "
    />
    <p
      v-if="rangeError"
      id="experience-range-error"
      class="text-label text-danger-600"
      role="alert"
    >
      {{ rangeError }}
    </p>
  </BaseCard>
</template>
