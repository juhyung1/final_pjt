<script setup lang="ts">
import { computed, ref } from 'vue'
import AnalysisHeader from '@/components/analysis/AnalysisHeader.vue'
import AnalysisEmpty from '@/components/analysis/AnalysisEmpty.vue'
import AnalysisStatusNotices from '@/components/analysis/AnalysisStatusNotices.vue'
import BriefingCard from '@/components/analysis/BriefingCard.vue'
import EvidencePanel from '@/components/analysis/EvidencePanel.vue'
import PeriodPicker from '@/components/analysis/PeriodPicker.vue'
import ScoreOverview from '@/components/analysis/ScoreOverview.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import LoadingSwap from '@/components/common/LoadingSwap.vue'
import BaseToggleGroup from '@/components/common/BaseToggleGroup.vue'
import LoadError from '@/components/record/LoadError.vue'
import ShareCreateModal from '@/components/share/ShareCreateModal.vue'
import { useAnalysisPage } from '@/features/analysis/composables/useAnalysisPage'
import { useAnalysisQuery } from '@/features/analysis/composables/useAnalysisQuery'
import { proposalRoleId } from '@/utils/analysisProposal'
import { WIDE_PERIOD_DAYS, canWiden, hasNoPlottable } from '@/utils/analysisRerun'
import type { Option } from '@/types/common'

// S-10 직무 분석(4분면). 최신 분석을 4분면·표로 보여 주고, 직무를 고르면 S-11 근거 패널을 연다.
// 데이터와 분석 실행은 useAnalysisPage, 주소 쿼리(보기·열린 직무)는 useAnalysisQuery 가 맡고 이 파일은 조립한다.
const page = useAnalysisPage()
const {
  analysis,
  loading,
  loaded,
  error,
  hasRecords,
  running,
  runError,
  selectedPeriod,
  periodError,
} = page
const { view, selectedId, setView, selectRole, closePanel } = useAnalysisQuery()

const selectedRole = computed(
  () => analysis.value?.scores.find((s) => s.jobRoleId === selectedId.value) ?? null,
)

// 고르기 전에는 두 점수가 가장 높은 직무의 근거를 보인다.
const firstRole = computed(() => {
  const scores = analysis.value?.scores ?? []
  const id = proposalRoleId(scores, null)
  return scores.find((s) => s.jobRoleId === id) ?? null
})

const VIEWS: Option<'chart' | 'table'>[] = [
  { value: 'chart', label: '4분면' },
  { value: 'table', label: '표' },
]

// "실험 제안 받기 →": S-12 는 직무가 있어야 제안을 받는다. 고른 직무(없으면 가장 유력한 직무)를 쿼리로 넘긴다.
const proposalTo = computed(() => {
  const id = proposalRoleId(analysis.value?.scores ?? [], selectedId.value)
  return { name: 'ExperimentProposal', query: id === null ? {} : { jobRoleId: String(id) } }
})

// 4분면에 찍을 직무가 하나도 없고 기간을 더 넓힐 수 있으면 "최근 30일로 다시 분석"을 권한다.
const offerWide = computed(
  () =>
    !!analysis.value &&
    hasNoPlottable(analysis.value.scores) &&
    canWiden({ periodStart: analysis.value.periodStart, periodEnd: analysis.value.periodEnd }),
)

// 멘토 읽기 전용 공유(JL15): "멘토에게 공유"가 모달을 연다. 근거 패널로 보던 직무가 있으면 그 직무를 미리 고른다.
const shareOpen = ref(false)
</script>

<template>
  <div class="flex w-full flex-col gap-6">
    <AnalysisHeader
      :analysis="analysis"
      :running="running"
      @rerun="page.runAnalysis"
      @share="shareOpen = true"
    />

    <!-- 분석 기간: 기록이 있을 때만 보인다. 분석하기·다시 분석이 이 기간으로 요청한다. -->
    <BaseCard
      v-if="loaded && !error && (analysis || hasRecords !== false)"
      padding="xs"
      data-tour="analysis-period"
    >
      <PeriodPicker v-model="selectedPeriod" :error="periodError" :disabled="running" />
    </BaseCard>

    <LoadingSwap :loading="loading && !loaded" class="flex w-full flex-col gap-6">
      <template #skeleton>
        <BaseSkeletonArea class="flex flex-col gap-6">
          <BaseSkeleton size-class="h-16 w-60 self-end md:h-5" />
          <BaseSkeleton shape="block" size-class="h-76 md:h-41 lg:h-37" />
          <BaseSkeleton size-class="h-10 w-32" />
          <BaseSkeleton shape="block" size-class="h-139 md:h-133" />
          <BaseSkeleton shape="block" size-class="h-76 md:h-49" />
        </BaseSkeletonArea>
      </template>

      <LoadError v-if="error" :message="error.message" :request-id="error.requestId">
        <BaseButton variant="secondary" @click="page.load">다시 시도</BaseButton>
      </LoadError>

      <!-- 분석 없음 -->
      <AnalysisEmpty
        v-else-if="!analysis"
        :has-records="hasRecords"
        :running="running"
        :run-error="runError"
        @run="page.runAnalysis"
      />

      <template v-else>
        <AnalysisStatusNotices
          :status="analysis.status"
          :running="running"
          :period="selectedPeriod"
          :run-error="runError"
          @rerun="page.runAnalysis"
        />

        <BaseToggleGroup
          :model-value="view"
          :options="VIEWS"
          label="보기 전환"
          @update:model-value="setView"
        />

        <div class="flex flex-col items-start gap-6 lg:flex-row">
          <div class="w-full min-w-0 lg:flex-1">
            <ScoreOverview
              :scores="analysis.scores"
              :view="view"
              :selected-id="selectedId"
              @select="selectRole"
            />
            <div
              v-if="offerWide"
              class="mt-3 flex flex-wrap items-center gap-3 rounded-md bg-surface-soft p-3"
            >
              <p class="flex-1 text-label text-ink-soft">
                기간이 짧아 4분면이 비었을 수 있어요. 기간을 넓혀 다시 분석해 볼까요?
              </p>
              <BaseButton
                variant="secondary"
                :loading="running"
                loading-text="분석 중…"
                @click="page.runWideAnalysis"
              >
                최근 {{ WIDE_PERIOD_DAYS }}일로 다시 분석
              </BaseButton>
            </div>
          </div>
          <Transition enter-active-class="animate-sheet-up" leave-active-class="animate-sheet-down">
            <EvidencePanel
              v-if="selectedRole"
              class="w-full lg:w-92 lg:shrink-0"
              :analysis-id="analysis.id"
              :role="selectedRole"
              :period-start="analysis.periodStart"
              :period-end="analysis.periodEnd"
              @close="closePanel"
            />
          </Transition>
          <EvidencePanel
            v-if="!selectedRole && firstRole"
            class="w-full lg:w-92 lg:shrink-0"
            passive
            :analysis-id="analysis.id"
            :role="firstRole"
            :period-start="analysis.periodStart"
            :period-end="analysis.periodEnd"
          />
        </div>

        <BriefingCard
          :analysis-id="analysis.id"
          :current="analysis.status === 'CURRENT'"
          :proposal-to="proposalTo"
        />
      </template>
    </LoadingSwap>

    <ShareCreateModal
      v-if="analysis"
      v-model="shareOpen"
      :analysis="analysis"
      :initial-role-id="selectedId ?? undefined"
    />
  </div>
</template>
