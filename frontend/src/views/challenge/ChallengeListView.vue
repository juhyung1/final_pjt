<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSegmentedControl from '@/components/common/BaseSegmentedControl.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import LoadError from '@/components/record/LoadError.vue'
import ChallengeCard from '@/features/challenge/components/ChallengeCard.vue'
import { useChallengeList } from '@/features/challenge/composables/useChallengeList'
import type { Option } from '@/types/common'
import { cn } from '@/utils/cn'

// S-26 챌린지 목록. 불러오기는 useChallengeList 가 맡고 이 파일은 화면을 조립한다.
const router = useRouter()
const { items, loading, loaded, error, load } = useChallengeList()

// 실험실 탭: 내 실험(S-13) / 챌린지(이 화면)
const LAB_TABS: Option<string>[] = [
  { value: 'experiments', label: '내 실험' },
  { value: 'challenges', label: '챌린지' },
]
const selectTab = (value: string) => {
  if (value === 'experiments') router.push({ name: 'ExperimentList' })
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <BasePageHeader
      eyebrow="실험실 · 챌린지"
      title="챌린지"
      description="진행 중인 챌린지를 보고 골라요."
    />

    <BaseSegmentedControl
      :options="LAB_TABS"
      model-value="challenges"
      label="실험실"
      @select="selectTab"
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
        title="진행 중인 챌린지가 없어요"
        message="챌린지는 운영자가 열어요. 새 챌린지가 열리면 여기에 보여요."
      />

      <ul
        v-if="items.length"
        :class="
          cn(
            'grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 transition-opacity duration-fast ease-out-soft',
            loading && 'opacity-60',
          )
        "
        :aria-busy="loading"
      >
        <li v-for="item in items" :key="item.id" class="min-w-0">
          <ChallengeCard :item="item" />
        </li>
      </ul>
      <p v-if="items.length" class="-mt-3 text-xs text-text-muted">진행 중인 챌린지가 먼저 와요.</p>
    </template>
  </div>
</template>
