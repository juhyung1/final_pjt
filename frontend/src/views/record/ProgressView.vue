<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import LoadingSwap from '@/components/common/LoadingSwap.vue'
import LoadError from '@/components/record/LoadError.vue'
import ProgressActivity from '@/features/progress/components/ProgressActivity.vue'
import ProgressChart from '@/features/progress/components/ProgressChart.vue'
import ProgressDetail from '@/features/progress/components/ProgressDetail.vue'
import { useProgress } from '@/features/progress/composables/useProgress'
import type { ProgressTab } from '@/features/progress/types/progress'
import { cn } from '@/utils/cn'

// WF28 진행 기록(직무 분석 / 진행 기록). 상태·불러오기는 useProgress 가 맡고 이 파일은 화면을 조립한다.
const {
  tab,
  loading,
  error,
  experiences,
  plotted,
  yMax,
  selected,
  dayExperiences,
  selectedDate,
  load,
} = useProgress()

const TABS: { value: ProgressTab; label: string }[] = [
  { value: 'activity', label: '활동 기록' },
  { value: 'preference', label: '하고 싶은 일' },
]
const TAB = 'rounded-md px-4.5 py-3 text-body-md font-semibold'
</script>

<template>
  <div class="flex flex-col gap-6">
    <BasePageHeader title="진행 기록" />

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
      <template #skeleton>
        <BaseSkeletonArea class="flex flex-col items-start gap-6.75 min-[1440px]:flex-row">
          <BaseSkeleton
            shape="block"
            size-class="aspect-340/330 h-auto sm:aspect-852/523 min-[1440px]:min-w-0 min-[1440px]:flex-1"
          />
          <div class="flex w-full flex-col gap-4 min-[1440px]:w-56 min-[1440px]:shrink-0">
            <BaseSkeleton size-class="h-6 w-20" />
            <BaseSkeleton size-class="h-12 w-24" />
            <BaseSkeleton size-class="h-6 w-48" />
            <BaseSkeleton size-class="h-24 w-full" />
          </div>
        </BaseSkeletonArea>
      </template>

      <LoadError v-if="error" :message="error.message" :request-id="error.requestId">
        <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
      </LoadError>

      <BaseEmpty
        v-else-if="tab === 'activity' ? !experiences.length : !selected"
        :message="
          tab === 'activity'
            ? '아직 남긴 경험 기록이 없어요.'
            : '아직 점수를 남긴 체크아웃이 없어요.'
        "
      >
        <BaseButton variant="create" :to="{ name: 'ExperienceNew' }">첫 경험 기록하기</BaseButton>
      </BaseEmpty>

      <ProgressActivity v-else-if="tab === 'activity'" :experiences="experiences" />

      <div v-else-if="selected" class="flex flex-col items-start gap-6.75 min-[1440px]:flex-row">
        <ProgressChart
          :points="plotted"
          :y-max="yMax"
          :selected-date="selectedDate || selected.date"
          @select="selectedDate = $event"
        />
        <ProgressDetail :selected="selected" :experiences="dayExperiences" />
      </div>
    </LoadingSwap>
  </div>
</template>
