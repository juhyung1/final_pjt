<script setup lang="ts">
import { computed, ref } from 'vue'
import { EXPERIENCE_TYPES } from '@/api/experiences'
import BaseDateInput from '@/components/common/BaseDateInput.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseDatePresets from '@/components/common/BaseDatePresets.vue'
import BaseOptionGroup from '@/components/common/BaseOptionGroup.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import { seoulToday } from '@/api/challengeStreak'
import type { CompetencyOption, JobRoleOption } from '@/types/experience'
import { EXPERIENCE_MIN_DATE } from '@/utils/experiencePeriod'
import { roleOptions } from '../experienceFilterChips'
import type { ExperienceFilters } from '../types/list'

// S-06 필터 창(검색창의 깔때기 버튼으로 연다): 직무 · 기간 · 종류 · 역량. 값이 바뀌면 apply 를 보내 부모가 주소를 바꾸게 한다.
interface Props {
  roles: JobRoleOption[]
  competencyOptions: CompetencyOption[]
  rangeError: string
}

const { roles } = defineProps<Props>()
defineEmits<{ (e: 'apply'): void; (e: 'reset'): void; (e: 'close'): void }>()
const filters = defineModel<ExperienceFilters>({ required: true })
// 달력에서 고를 수 있는 날짜는 작성 폼과 같은 2000-01-01 ~ 오늘(서울 기준)이다. 직접 친 값은 부모의 rangeError 가 막는다.
const today = seoulToday()
// 날짜 칸에 치다 만 글자는 값이 '' 라 초기화해도 값이 안 바뀐다. key 를 바꿔 칸을 새로 그려 글자까지 비운다.
const resetCount = ref(0)
const jobOptions = computed(() => roleOptions(roles))
</script>

<template>
  <BaseCard as="form" gap="loose" role="search" aria-label="경험 기록 필터" @submit.prevent>
    <div class="flex items-center gap-3">
      <h2 class="mr-auto font-heading text-title-sm text-ink">필터</h2>
      <BaseTextButton
        @click="
          () => {
            resetCount++
            $emit('reset')
          }
        "
      >
        필터 초기화
      </BaseTextButton>
      <button
        type="button"
        class="-mr-2 flex size-8 cursor-pointer items-center justify-center rounded-md text-xl text-text-muted hover:bg-neutral-100"
        aria-label="필터 닫기"
        @click="$emit('close')"
      >
        ×
      </button>
    </div>
    <BaseOptionGroup
      v-if="roles.length"
      :model-value="filters.jobRoleId"
      :options="jobOptions"
      name="experience-job-role"
      label="직무"
      variant="chip"
      @update:model-value="
        (value) => {
          filters.jobRoleId = value ?? ''
          $emit('apply')
        }
      "
    />
    <div class="flex flex-col gap-3">
      <div class="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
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
      </div>
      <p
        v-if="rangeError"
        id="experience-range-error"
        class="text-label text-danger-600"
        role="alert"
      >
        {{ rangeError }}
      </p>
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
    </div>
    <BaseSelect v-model="filters.type" label="종류" @change="$emit('apply')">
      <option value="">전체</option>
      <option v-for="t in EXPERIENCE_TYPES" :key="t.value" :value="t.value">{{ t.label }}</option>
    </BaseSelect>
    <BaseSelect v-model="filters.competencyId" label="역량" @change="$emit('apply')">
      <option value="">전체</option>
      <option v-for="c in competencyOptions" :key="c.id" :value="String(c.id)">
        {{ c.name }}
      </option>
    </BaseSelect>
  </BaseCard>
</template>
