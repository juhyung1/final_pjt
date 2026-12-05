<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import AnalysisHeader from '@/components/analysis/AnalysisHeader.vue'
import AnalysisNotice from '@/components/analysis/AnalysisNotice.vue'
import BriefingCard from '@/components/analysis/BriefingCard.vue'
import EvidencePanel from '@/components/analysis/EvidencePanel.vue'
import PeriodPicker from '@/components/analysis/PeriodPicker.vue'
import ScoreOverview from '@/components/analysis/ScoreOverview.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import ShareCreateModal from '@/components/share/ShareCreateModal.vue'
import { useAnalysisPage } from '@/features/analysis/composables/useAnalysisPage'
import { useAnalysisQuery } from '@/features/analysis/composables/useAnalysisQuery'
import { cn } from '@/utils/cn'

// S-10 직무 분석(4분면). 최신 분석을 4분면·표로 보여 주고, 직무를 고르면 S-11 근거 패널을 연다.
// 데이터와 분석 실행은 useAnalysisPage, 주소 쿼리(보기·열린 직무)는 useAnalysisQuery 가 맡고 이 파일은 조립한다.
const router = useRouter()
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

// 멘토 읽기 전용 공유(JL15): "멘토에게 공유"가 모달을 연다. 근거 패널로 보던 직무가 있으면 그 직무를 미리 고른다.
const shareOpen = ref(false)

// S-28 역할 희망 카드로 간다. 근거 패널로 보던 직무가 있으면 그 직무를 미리 고른다.
const openRoleCard = () =>
  router.push({
    name: 'RoleCard',
    query: selectedId.value ? { jobRoleId: String(selectedId.value) } : {},
  })
</script>

<template>
  <div class="flex w-full flex-col gap-4">
    <AnalysisHeader
      :analysis="analysis"
      :running="running"
      @role-card="openRoleCard"
      @share="shareOpen = true"
      @rerun="page.runAnalysis"
    />

    <!-- 분석 기간: 기록이 있을 때만 보인다. 분석하기·다시 분석이 이 기간으로 요청한다. -->
    <BaseCard v-if="loaded && !error && (analysis || hasRecords !== false)">
      <PeriodPicker v-model="selectedPeriod" :error="periodError" :disabled="running" />
    </BaseCard>

    <div v-if="loading && !loaded" class="flex justify-center p-10"><BaseSpinner size="lg" /></div>

    <LoadError v-else-if="error" :message="error.message" :request-id="error.requestId">
      <BaseButton variant="secondary" @click="page.load">다시 시도</BaseButton>
    </LoadError>

    <!-- 분석 없음 -->
    <BaseCard v-else-if="!analysis">
      <BaseEmpty
        :message="
          hasRecords === false
            ? '아직 경험 기록이 없어요. 기록을 쌓으면 직무별로 분석해 드려요.'
            : '기록을 쌓고 분석해 보세요.'
        "
      >
        <BaseButton v-if="hasRecords === false" @click="router.push({ name: 'ExperienceNew' })">
          첫 경험 기록하기
        </BaseButton>
        <BaseButton v-else :loading="running" @click="page.runAnalysis">분석하기</BaseButton>
      </BaseEmpty>
      <AnalysisNotice v-if="runError" tone="danger" role="alert">
        <span>
          {{ runError.message }}
          <span v-if="runError.requestId" class="block text-caption">
            문의 번호 {{ runError.requestId }}
          </span>
        </span>
      </AnalysisNotice>
    </BaseCard>

    <template v-else>
      <AnalysisNotice v-if="analysis.status === 'STALE'" tone="warning" role="status">
        <span>기록이 바뀌었어요. 다시 분석해 주세요.</span>
        <BaseButton size="sm" :loading="running" @click="page.runAnalysis">다시 분석</BaseButton>
      </AnalysisNotice>
      <AnalysisNotice v-else-if="analysis.status === 'INVALIDATED'" tone="danger" role="status">
        <span>근거로 쓴 기록이 지워져서 이 분석은 믿기 어려워요. 다시 분석해 주세요.</span>
        <BaseButton size="sm" :loading="running" @click="page.runAnalysis">다시 분석</BaseButton>
      </AnalysisNotice>
      <AnalysisNotice v-if="runError" tone="danger" role="alert">
        <span>
          {{ runError.message }}
          <span v-if="runError.requestId" class="block text-caption">
            문의 번호 {{ runError.requestId }}
          </span>
        </span>
      </AnalysisNotice>

      <div :class="cn('flex flex-col items-start gap-4', selectedRole && 'lg:flex-row')">
        <div class="flex w-full min-w-0 flex-col gap-4 lg:flex-1">
          <ScoreOverview
            :scores="analysis.scores"
            :view="view"
            :selected-id="selectedId"
            @update:view="setView"
            @select="selectRole"
          />
          <BriefingCard :analysis-id="analysis.id" :current="analysis.status === 'CURRENT'" />
        </div>

        <EvidencePanel
          v-if="selectedRole"
          class="w-full lg:w-95 lg:shrink-0"
          :analysis-id="analysis.id"
          :role="selectedRole"
          :period-start="analysis.periodStart"
          :period-end="analysis.periodEnd"
          @close="closePanel"
        />
      </div>
    </template>

    <ShareCreateModal
      v-if="analysis"
      v-model="shareOpen"
      :analysis="analysis"
      :initial-role-id="selectedId ?? undefined"
    />
  </div>
</template>
