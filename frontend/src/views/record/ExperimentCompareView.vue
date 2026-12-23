<script setup lang="ts">
import AnalysisTimelineCard from '@/components/analysis/AnalysisTimelineCard.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import CompareResultSkeleton from '@/components/experiment/CompareResultSkeleton.vue'
import CompareBlocked from '@/components/experiment/CompareBlocked.vue'
import CompareEvidenceList from '@/components/experiment/CompareEvidenceList.vue'
import CompareHeader from '@/components/experiment/CompareHeader.vue'
import CompareQuadrant from '@/components/experiment/CompareQuadrant.vue'
import CompareRolesTable from '@/components/experiment/CompareRolesTable.vue'
import RecordAsExperience from '@/components/experiment/RecordAsExperience.vue'
import ExperimentLoadError from '@/components/experiment/ExperimentLoadError.vue'
import ExperimentPageShell from '@/components/experiment/ExperimentPageShell.vue'
import LoadError from '@/components/record/LoadError.vue'
import { computed } from 'vue'
import {
  periodText,
  useExperimentCompare,
} from '@/features/experiment/composables/useExperimentCompare'

// S-16 전후 비교. 데이터는 useExperimentCompare 가 만들고 이 파일은 화면을 조립한다.
// 아래에는 이 직무의 분석 이력을 잇는 "변화 흐름" 카드(AnalysisTimelineCard)가 따로 붙는다.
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
  roles,
  holdNotes,
  unreliable,
  canRecompare,
  recompareBusy,
  recompareError,
  rebuildFailed,
  proposalLink,
  roleCardLink,
} = page

// 비교의 "후"는 지금 저장돼 있는 후 분석이다. 완료 때 만들어지지만, 경험을 기록하고 돌아오거나 "다시 비교"를 누르면 새로 만들어진다.
// 그래서 끝낸 날이 아니라 지금 후 분석의 기간을 보여 준다.
const afterPeriodText = computed(() => {
  const period = periodText(compare.value?.after)
  return period ? ` (${period})` : ''
})
const COMPARE_RECORD_HINT =
  '기록한 경험은 직무 분석에 반영돼요. 기록을 마치고 돌아오면 이 비교의 "후"도 새 분석으로 다시 만들어져요.'

const NOTICE = 'rounded-row bg-chip-neutral px-4 py-3 text-sm text-ink-soft'
</script>

<template>
  <ExperimentPageShell
    :back-to="{ name: 'ExperimentDetail', params: { id } }"
    back-label="실험 상세"
  >
    <BaseSkeletonArea v-if="loading && !experiment" class="flex flex-col gap-6">
      <div class="flex flex-col gap-3">
        <BaseSkeleton size-class="h-14 w-2/3 md:h-7 lg:h-11" />
        <BaseSkeleton size-class="h-49 w-full md:h-27 lg:h-18" />
      </div>
      <CompareResultSkeleton />
    </BaseSkeletonArea>

    <ExperimentLoadError v-else-if="error && !experiment" :error="error" @retry="page.load" />

    <template v-else-if="experiment">
      <CompareHeader
        :title="experiment.task"
        :job-role-name="experiment.jobRoleName"
        :before="periodText(compare?.before)"
        :after="periodText(compare?.after)"
      />

      <!-- 다시 만들기가 실패해서 돌아왔거나 후 분석이 오래됐으면 비교 결과가 없거나 불러오지 못한 상태에서도 다시 시도할 수 있어야 한다 -->
      <div
        v-if="canRecompare"
        :class="[NOTICE, 'flex flex-col items-start gap-3 sm:flex-row sm:items-center']"
        role="status"
      >
        <p class="m-0 min-w-0 flex-1">
          <template v-if="rebuildFailed || recompareError">
            새 기록을 비교에 반영하지 못했어요. 기록은 저장돼 있으니 다시 시도해 주세요.
          </template>
          <template v-else>
            회고를 저장한 뒤에 기록이 바뀌었어요. 새 기록을 반영해서 다시 비교할 수 있어요.
          </template>
        </p>
        <BaseButton
          size="sm"
          :loading="recompareBusy || loading"
          loading-text="반영 중…"
          @click="page.recompare"
        >
          새 기록 반영해 다시 비교
        </BaseButton>
      </div>

      <!-- 비교할 수 없을 때 -->
      <CompareBlocked
        v-if="blocked !== ''"
        :kind="blocked"
        :loading="loading"
        @refresh="page.load"
      />

      <!-- 비교 결과 불러오기 -->
      <BaseSkeletonArea v-else-if="loading && !compare">
        <CompareResultSkeleton />
      </BaseSkeletonArea>

      <LoadError
        v-else-if="error"
        :message="error.status === 404 ? '비교할 분석을 찾을 수 없어요.' : error.message"
        :request-id="error.requestId"
      >
        <BaseButton variant="secondary" @click="page.load">다시 시도</BaseButton>
      </LoadError>

      <BaseEmpty v-else-if="compare && !role" message="이 직무의 비교 정보가 없어요." />

      <template v-else-if="compare && role">
        <p v-if="!canRecompare" :class="NOTICE" role="status">
          이 비교의 "후"는 지금 저장된 후 분석{{ afterPeriodText }} 기준이에요. 실험을 끝낸 뒤 경험을
          기록하면 "후" 분석이 새로 만들어져 비교에 반영돼요.
          <template v-if="unreliable">
            분석 뒤에 기록이 바뀌거나 지워져서 지금 기록과 다를 수 있어요.
          </template>
        </p>
        <div v-if="!changed" :class="[NOTICE, 'flex flex-col items-start gap-3']" role="status">
          <p class="m-0">달라진 점이 아직 없어요.</p>
          <RecordAsExperience :experiment-id="id" :hint="COMPARE_RECORD_HINT" />
        </div>

        <CompareQuadrant
          :job-role-name="role.jobRoleName"
          :before="role.quadrant.before"
          :after="role.quadrant.after"
          :changed="role.quadrantChanged"
        />
        <CompareRolesTable :roles="roles" :highlight-id="role.jobRoleId" :hold-notes="holdNotes" />
        <CompareEvidenceList
          v-if="compare.newEvidence.length"
          :items="compare.newEvidence"
          :link-of="page.evidenceLink"
        />
      </template>

      <!-- 변화 흐름(JL10 확장): 위쪽 비교와 따로 불러온다. 이 카드가 실패해도 비교는 그대로 보인다. Figma 에 없는 카드라 새 근거 아래에 둔다. -->
      <AnalysisTimelineCard
        v-if="experiment.jobRoleId"
        :job-role-id="experiment.jobRoleId"
        :job-role-name="experiment.jobRoleName"
        :experiment-id="experiment.id"
        :after-snapshot-id="experiment.afterSnapshotId"
      />

      <div class="flex flex-wrap items-center justify-end gap-2">
        <!-- 직무 희망 카드 만들기: Figma 버튼 줄에 없는 기능이라 줄 맨 왼쪽에 둔다(인벤토리 "추가 제작 필요"). -->
        <BaseButton class="mr-auto" variant="ghost" size="sm" :to="roleCardLink">
          직무 희망 카드 만들기
        </BaseButton>
        <BaseButton variant="ghost" :to="{ name: 'AnalysisProgress' }">진행 기록 보기</BaseButton>
        <BaseButton variant="secondary" :to="{ name: 'Analysis' }">분석 보기</BaseButton>
        <BaseButton :to="proposalLink">실험 제안으로 →</BaseButton>
      </div>
    </template>
  </ExperimentPageShell>
</template>
