<script setup lang="ts">
import { useRouter } from 'vue-router'
import AnalysisTimelineCard from '@/components/analysis/AnalysisTimelineCard.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import CompareBlocked from '@/components/experiment/CompareBlocked.vue'
import CompareEvidenceList from '@/components/experiment/CompareEvidenceList.vue'
import CompareQuadrant from '@/components/experiment/CompareQuadrant.vue'
import CompareScoreTable from '@/components/experiment/CompareScoreTable.vue'
import ExperimentLoadError from '@/components/experiment/ExperimentLoadError.vue'
import ExperimentPageShell from '@/components/experiment/ExperimentPageShell.vue'
import LoadError from '@/components/record/LoadError.vue'
import {
  periodText,
  useExperimentCompare,
} from '@/features/experiment/composables/useExperimentCompare'

// S-16 전후 비교. 데이터는 useExperimentCompare 가 만들고 이 파일은 화면을 조립한다.
// 아래에는 이 직무의 분석 이력을 잇는 "변화 흐름" 카드(AnalysisTimelineCard)가 따로 붙는다.
const router = useRouter()
const page = useExperimentCompare()
const {
  id,
  experiment,
  compare,
  loading,
  error,
  blocked,
  changed,
  role,
  rows,
  holdNotes,
  unreliable,
  beforeQuadrant,
  afterQuadrant,
  proposalLink,
  roleCardLink,
} = page

const NOTICE = 'rounded-row bg-chip-neutral px-4 py-3'
</script>

<template>
  <ExperimentPageShell
    :back-to="{ name: 'ExperimentDetail', params: { id } }"
    back-label="← 실험 상세"
  >
    <div v-if="loading && !experiment" class="flex justify-center p-10">
      <BaseSpinner size="lg" />
    </div>

    <ExperimentLoadError v-else-if="error && !experiment" :error="error" @retry="page.load" />

    <template v-else-if="experiment">
      <header>
        <h1 class="font-heading text-display font-bold text-ink">전후 비교</h1>
        <p class="mt-2 flex flex-wrap gap-x-3 gap-y-1">
          <span class="font-medium break-words">{{ experiment.task }}</span>
          <RouterLink
            v-if="experiment.jobRoleId"
            class="text-body-sm text-primary"
            :to="{ name: 'JobDetail', params: { id: experiment.jobRoleId } }"
          >
            {{ experiment.jobRoleName || '직무 보기' }}
          </RouterLink>
        </p>
        <p
          v-if="compare && (periodText(compare.before) || periodText(compare.after))"
          class="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-body-sm text-ink-muted"
        >
          <span v-if="periodText(compare.before)">전: {{ periodText(compare.before) }} 분석</span>
          <span v-if="periodText(compare.after)">후: {{ periodText(compare.after) }} 분석</span>
        </p>
      </header>

      <!-- 비교할 수 없을 때 -->
      <CompareBlocked
        v-if="blocked !== ''"
        :kind="blocked"
        :loading="loading"
        @refresh="page.load"
      />

      <!-- 비교 결과 불러오기 -->
      <div v-else-if="loading && !compare" class="flex justify-center p-10">
        <BaseSpinner size="lg" />
      </div>

      <LoadError
        v-else-if="error"
        :message="error.status === 404 ? '비교할 분석을 찾을 수 없어요.' : error.message"
        :request-id="error.requestId"
      >
        <BaseButton variant="secondary" @click="page.load">다시 시도</BaseButton>
      </LoadError>

      <BaseEmpty v-else-if="compare && !role" message="이 직무의 비교 정보가 없어요." />

      <template v-else-if="compare && role">
        <p v-if="unreliable" :class="NOTICE" role="status">
          분석 뒤에 기록이 바뀌거나 지워졌어요. 이 비교는 분석할 때의 기록 기준이라 지금 기록과 다를
          수 있어요.
        </p>
        <p v-if="!changed" :class="NOTICE" role="status">달라진 점이 아직 없어요.</p>

        <CompareScoreTable :rows="rows" :hold-notes="holdNotes" />
        <CompareQuadrant
          :before="beforeQuadrant"
          :after="afterQuadrant"
          :changed="role.quadrantChanged"
        />
        <CompareEvidenceList
          v-if="compare.newEvidence.length"
          :items="compare.newEvidence"
          :link-of="page.evidenceLink"
        />
      </template>

      <!-- 변화 흐름(JL10 확장): 위쪽 비교와 따로 불러온다. 이 카드가 실패해도 비교는 그대로 보인다. -->
      <AnalysisTimelineCard
        v-if="experiment.jobRoleId"
        :job-role-id="experiment.jobRoleId"
        :job-role-name="experiment.jobRoleName"
        :experiment-id="experiment.id"
        :after-snapshot-id="experiment.afterSnapshotId"
      />

      <div class="flex flex-wrap justify-end gap-2">
        <BaseButton variant="secondary" @click="router.push({ name: 'Analysis' })">
          분석 보기
        </BaseButton>
        <BaseButton variant="secondary" @click="router.push(roleCardLink)">
          역할 희망 카드 만들기
        </BaseButton>
        <BaseButton @click="router.push(proposalLink)">다음 실험 제안받기</BaseButton>
      </div>
    </template>
  </ExperimentPageShell>
</template>
