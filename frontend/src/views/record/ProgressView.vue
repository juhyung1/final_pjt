<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import LoadingSwap from '@/components/common/LoadingSwap.vue'
import ExperimentStatusTabs from '@/components/experiment/ExperimentStatusTabs.vue'
import LoadError from '@/components/record/LoadError.vue'
import ProgressActivity from '@/features/progress/components/ProgressActivity.vue'
import WishRanking from '@/features/progress/components/WishRanking.vue'
import { useProgress } from '@/features/progress/composables/useProgress'
import type { ProgressTab } from '@/features/progress/types/progress'

// WF28 진행 기록(직무 분석 / 진행 기록). 상태·불러오기는 useProgress 가 맡고 이 파일은 화면을 조립한다.
const { tab, loading, error, experiences, wishes, load } = useProgress()

const TABS: { value: ProgressTab; label: string }[] = [
  { value: 'activity', label: '활동 기록' },
  { value: 'preference', label: '또 하고 싶었던 일' },
]
</script>

<template>
  <div class="flex flex-col gap-6">
    <BasePageHeader title="진행 기록" />

    <ExperimentStatusTabs
      :model-value="tab"
      :options="TABS"
      label="진행 데이터 선택"
      @update:model-value="tab = $event as ProgressTab"
    />

    <LoadingSwap :loading="loading" class="flex flex-col gap-6">
      <template #skeleton>
        <BaseSkeletonArea v-if="tab === 'activity'" class="flex flex-col gap-5">
          <div class="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_16rem]">
            <BaseSkeleton shape="block" size-class="h-72" />
            <BaseSkeleton shape="block" size-class="h-66" />
          </div>
          <BaseSkeleton shape="block" size-class="h-45 lg:h-37" />
        </BaseSkeletonArea>
        <BaseSkeletonArea v-else>
          <BaseSkeleton shape="block" size-class="h-72 lg:h-57" />
        </BaseSkeletonArea>
      </template>

      <LoadError v-if="error" :message="error.message" :request-id="error.requestId">
        <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
      </LoadError>

      <BaseEmpty
        v-else-if="tab === 'activity' ? !experiences.length : !wishes.length"
        :message="
          tab === 'activity'
            ? '아직 남긴 경험 기록이 없어요.'
            : '아직 점수를 남긴 체크아웃이 없어요.'
        "
      >
        <BaseButton :to="{ name: 'ExperienceNew' }">첫 경험 기록하기</BaseButton>
      </BaseEmpty>

      <ProgressActivity v-else-if="tab === 'activity'" :experiences="experiences" />

      <WishRanking v-else :items="wishes" />
    </LoadingSwap>
  </div>
</template>
