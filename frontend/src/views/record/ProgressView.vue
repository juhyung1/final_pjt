<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import LoadingSwap from '@/components/common/LoadingSwap.vue'
import LoadError from '@/components/record/LoadError.vue'
import ProgressChart from '@/features/progress/components/ProgressChart.vue'
import ProgressDetail from '@/features/progress/components/ProgressDetail.vue'
import { useProgress } from '@/features/progress/composables/useProgress'
import type { ProgressTab } from '@/features/progress/types/progress'
import { cn } from '@/utils/cn'

// WF28 진행 기록(직무 분석 / 진행 기록). 상태·불러오기는 useProgress 가 맡고 이 파일은 화면을 조립한다.
const { tab, loading, error, plotted, yMax, selected, dayExperiences, selectedDate, load } =
  useProgress()

const TABS: { value: ProgressTab; label: string }[] = [
  { value: 'activity', label: '활동 기록' },
  { value: 'preference', label: '작업 선호' },
]
const TAB = 'rounded-md px-4.5 py-3 text-body-md font-semibold'
</script>

<template>
  <div class="flex flex-col gap-6">
    <header class="flex flex-col gap-2">
      <p class="text-label font-semibold text-primary-800">직무 분석 / 진행 기록</p>
      <h1 class="font-heading text-hero tracking-tighter text-ink">기록으로 보는 나의 변화</h1>
      <p class="text-md text-ink-soft">점마다 확인한 경험과 회고를 한 시점씩 살펴보세요.</p>
    </header>

    <div class="flex gap-2" role="tablist" aria-label="진행 데이터 선택">
      <button
        v-for="item in TABS"
        :key="item.value"
        type="button"
        role="tab"
        :aria-selected="tab === item.value"
        :class="
          cn(
            TAB,
            tab === item.value
              ? 'bg-primary-50 text-primary-800'
              : 'border border-line bg-white text-ink-soft',
          )
        "
        @click="tab = item.value"
      >
        {{ item.label }}
      </button>
    </div>

    <LoadingSwap :loading="loading" class="flex flex-col gap-6">
      <template #skeleton><BaseSkeletonList :count="1" item-class="h-96" /></template>

      <LoadError v-if="error" :message="error.message" :request-id="error.requestId">
        <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
      </LoadError>

      <BaseEmpty
        v-else-if="!selected"
        :message="
          tab === 'activity' ? '아직 남긴 경험 기록이 없어요.' : '아직 점수를 남긴 체크인이 없어요.'
        "
      >
        <BaseButton :to="{ name: 'ExperienceNew' }">첫 경험 기록하기</BaseButton>
      </BaseEmpty>

      <div v-else class="flex flex-col items-start gap-6.75 lg:flex-row">
        <ProgressChart
          :tab="tab"
          :points="plotted"
          :y-max="yMax"
          :selected-date="selectedDate || selected.date"
          @select="selectedDate = $event"
        />
        <ProgressDetail :tab="tab" :selected="selected" :experiences="dayExperiences" />
      </div>
    </LoadingSwap>
  </div>
</template>
