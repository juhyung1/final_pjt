<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSegmentedControl from '@/components/common/BaseSegmentedControl.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import LoadingSwap from '@/components/common/LoadingSwap.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import ExperimentFormModal from '@/components/experiment/ExperimentFormModal.vue'
import ExperimentListItem from '@/components/experiment/ExperimentListItem.vue'
import ExperimentStatusTabs from '@/components/experiment/ExperimentStatusTabs.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useExperimentList } from '@/features/experiment/composables/useExperimentList'
import type { Option } from '@/types/common'
import { cn } from '@/utils/cn'

// S-13 내 실험(실험 목록). 상태 필터·쪽·불러오기·직접 작성 모달은 useExperimentList 가 맡고 이 파일은 화면을 조립한다.
// Figma 는 이 화면만 위아래 여백이 64 라서(본문 36·56 에 28·8 을 더한다) 간격을 28 로 둔다.
const router = useRouter()
const list = useExperimentList()
const {
  items,
  counts,
  loading,
  loaded,
  error,
  status,
  page,
  totalPages,
  formOpen,
  defaultJobRoleId,
} = list

// 실험실 탭: 내 실험(이 화면) / 챌린지(S-26)
const LAB_TABS: Option<string>[] = [
  { value: 'experiments', label: '내 실험' },
  { value: 'challenges', label: '챌린지 · 함께 도전' },
]
const selectTab = (value: string) => {
  if (value === 'challenges') router.push({ name: 'ChallengeList' })
}
</script>

<template>
  <div class="flex flex-col gap-7 pt-7 pb-2">
    <p class="m-0 text-sm font-bold text-primary-600">실험실 / 내 실험</p>
    <div class="flex items-center gap-6">
      <h1 class="m-0 min-w-0 flex-1 font-heading text-display text-neutral-900">내 실험</h1>
      <BaseButton size="lg" data-tour="experiment-actions" @click="list.openForm">직접 작성하기</BaseButton>
    </div>
    <p class="m-0 text-lg text-primary-800">
      계획부터 완료·중단까지, 내가 수락한 실험을 상태별로 확인해요.
    </p>

    <BaseSegmentedControl
      :options="LAB_TABS"
      model-value="experiments"
      label="실험실"
      @select="selectTab"
    />
    <p class="m-0 -mt-3 text-sm text-ink-soft">
      챌린지 탭에서 다른 사람과 같은 실험에 도전하고 체크인을 이어갈 수 있어요.
    </p>
    <ExperimentStatusTabs
      data-tour="experiment-status"
      :model-value="status"
      :counts="counts"
      @update:model-value="list.selectStatus"
    />

    <LoadingSwap :loading="loading && !loaded" class="flex flex-col gap-7">
      <template #skeleton><BaseSkeletonList item-class="h-28" /></template>

      <LoadError v-if="error && !loaded" :message="error.message" :request-id="error.requestId">
        <BaseButton variant="secondary" @click="list.load">다시 시도</BaseButton>
      </LoadError>

      <template v-else>
        <LoadError v-if="error" :message="error.message" :request-id="error.requestId">
          <BaseButton variant="secondary" @click="list.load">다시 시도</BaseButton>
        </LoadError>

        <BaseEmpty
          v-else-if="items.length === 0 && !loading && status === ''"
          message="아직 실험이 없어요. 작게 시작해 볼까요?"
        >
          <BaseButton @click="router.push({ name: 'ExperimentProposal' })">
            실험 제안으로
          </BaseButton>
        </BaseEmpty>

        <BaseEmpty v-else-if="items.length === 0 && !loading" message="이 상태의 실험이 없어요.">
          <BaseButton variant="secondary" @click="list.selectStatus('')">전체 보기</BaseButton>
        </BaseEmpty>

        <div v-if="loading" class="flex justify-center p-6"><BaseSpinner /></div>

        <ul
          v-if="items.length"
          :class="
            cn(
              'm-0 flex list-none flex-col gap-7 p-0 transition-opacity duration-fast ease-out-soft',
              loading && 'opacity-60',
            )
          "
          :aria-busy="loading"
        >
          <li v-for="item in items" :key="item.id"><ExperimentListItem :item="item" /></li>
        </ul>

        <BasePager
          v-if="totalPages > 1"
          :page="page"
          :total-pages="totalPages"
          @change="list.goToPage"
        />

        <!-- AI 제안 진입: Figma 목록에는 없는 자리라 목록 아래에 둔다(인벤토리 "추가 제작 필요"). -->
        <div v-if="items.length" class="flex items-center gap-2.5 text-sm text-ink-soft">
          AI에게 실험을 제안받고 싶다면
          <BaseButton variant="secondary" :to="{ name: 'ExperimentProposal' }">
            실험 제안으로
          </BaseButton>
        </div>
      </template>
    </LoadingSwap>

    <ExperimentFormModal
      v-model="formOpen"
      :default-job-role-id="defaultJobRoleId"
      @saved="list.onSaved"
    />
  </div>
</template>
