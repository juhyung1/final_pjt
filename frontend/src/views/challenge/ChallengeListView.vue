<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import ExperimentStatusTabs from '@/components/experiment/ExperimentStatusTabs.vue'
import LoadError from '@/components/record/LoadError.vue'
import { emptyMessageOf, PERIOD_TABS } from '@/features/challenge/challengePeriod'
import ChallengeCard from '@/features/challenge/components/ChallengeCard.vue'
import { useChallengeList } from '@/features/challenge/composables/useChallengeList'
import { useChallengePeriod } from '@/features/challenge/composables/useChallengePeriod'
import { cn } from '@/utils/cn'

// S-26 챌린지 목록. 불러오기는 useChallengeList, 기간 필터와 쪽은 useChallengePeriod 가 맡고 이 파일은 화면을 조립한다.
// 실험실 화면(LabView)의 탭 아래 내용이다. 필터 모양과 요소 간격은 내 실험과 같다.
const { items, loading, loaded, error, load } = useChallengeList()
const { period, shown, page, totalPages, counts, selectPeriod, goToPage } = useChallengePeriod(
  items,
  loaded,
)
</script>

<template>
  <div class="flex flex-col gap-7">
    <ExperimentStatusTabs
      :options="PERIOD_TABS"
      label="기간별 보기"
      :model-value="period"
      :counts="counts"
      @update:model-value="selectPeriod"
    />

    <div
      v-if="loading && !loaded"
      role="status"
      class="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
    >
      <span class="sr-only">불러오는 중</span>
      <BaseSkeleton v-for="n in 6" :key="n" shape="block" size-class="h-48" />
    </div>

    <LoadError v-else-if="error && !loaded" :message="error.message" :request-id="error.requestId">
      <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
    </LoadError>

    <template v-else>
      <LoadError v-if="error" :message="error.message" :request-id="error.requestId">
        <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
      </LoadError>

      <BaseEmpty
        v-else-if="items.length === 0"
        title="아직 챌린지가 없어요"
        message="챌린지는 운영자가 열어요. 새 챌린지가 열리면 여기에 보여요."
      />

      <BaseEmpty v-else-if="shown.length === 0" :message="emptyMessageOf(period)">
        <BaseButton variant="secondary" @click="selectPeriod('')">전체 보기</BaseButton>
      </BaseEmpty>

      <ul
        v-if="shown.length"
        :class="
          cn(
            'grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 transition-opacity duration-fast ease-out-soft',
            loading && 'opacity-60',
          )
        "
        :aria-busy="loading"
      >
        <li v-for="item in shown" :key="item.id" class="min-w-0">
          <ChallengeCard :item="item" />
        </li>
      </ul>
      <p v-if="shown.length && period === ''" class="-mt-3 text-xs text-text-muted">
        진행 중인 챌린지가 먼저 와요.
      </p>
      <BasePager v-if="shown.length" :page="page" :total-pages="totalPages" @change="goToPage" />
    </template>
  </div>
</template>
