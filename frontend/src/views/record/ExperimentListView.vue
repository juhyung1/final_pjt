<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BaseMonthBars from '@/components/common/BaseMonthBars.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import LoadingSwap from '@/components/common/LoadingSwap.vue'
import ExperimentFormModal from '@/components/experiment/ExperimentFormModal.vue'
import ExperimentListItem from '@/components/experiment/ExperimentListItem.vue'
import ExperimentStatusTabs from '@/components/experiment/ExperimentStatusTabs.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useExperimentList } from '@/features/experiment/composables/useExperimentList'
import { useMonthlyCompletions } from '@/features/experiment/composables/useMonthlyCompletions'
import { cn } from '@/utils/cn'

// S-13 내 실험(실험 목록). 상태 필터·쪽·불러오기·직접 작성 모달은 useExperimentList 가 맡고 이 파일은 화면을 조립한다.
// 실험실 화면(LabView)의 탭 아래 내용이다. 제목 블록·실험실 탭은 LabView 가 그리고, 요소 간격은 28 로 둔다.
const router = useRouter()
const list = useExperimentList()
const { months, load: loadMonths } = useMonthlyCompletions()
loadMonths()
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

// 제목 옆 "직접 작성하기"(LabView)가 작성 모달을 연다.
defineExpose({ openForm: list.openForm })
</script>

<template>
  <div class="flex flex-col gap-5">
    <ExperimentStatusTabs
      data-tour="experiment-status"
      :model-value="status"
      :counts="counts"
      @update:model-value="list.selectStatus"
    />

    <div class="flex flex-col gap-6 lg:flex-row lg:items-start">
      <!-- 완료한 실험이 하나도 없으면 빈 막대만 남으므로 그리지 않는다 -->
      <BaseCard
        v-if="months?.some((item) => item.count > 0)"
        as="section"
        padding="sm"
        class="shrink-0 lg:w-72"
        aria-label="월별 완료한 실험"
      >
        <div class="flex items-baseline justify-between gap-2">
          <h2 class="font-heading text-title-sm text-ink">월별 완료</h2>
          <span class="text-xs text-ink-muted">회고 저장일 기준</span>
        </div>
        <BaseMonthBars :months="months" unit="개" />
      </BaseCard>
      <BaseSkeleton
        v-else-if="loading && !loaded && !months"
        shape="block"
        size-class="h-60 shrink-0 lg:w-72"
      />

      <LoadingSwap :loading="loading && !loaded" class="flex min-w-0 flex-1 flex-col gap-5">
        <template #skeleton>
          <BaseSkeletonList :count="4" item-class="h-23 md:h-20" gap-class="gap-2" />
        </template>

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

          <BaseSkeletonList
            v-if="loading && !items.length"
            :count="4"
            item-class="h-23 md:h-20"
            gap-class="gap-2"
          />

          <ul
            v-if="items.length"
            :class="
              cn(
                'm-0 flex list-none flex-col gap-2 p-0 transition-opacity duration-fast ease-out-soft',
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
    </div>

    <ExperimentFormModal
      v-model="formOpen"
      :default-job-role-id="defaultJobRoleId"
      @saved="list.onSaved"
    />
  </div>
</template>
