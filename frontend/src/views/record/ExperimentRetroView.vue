<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import ExperimentStatusBadge from '@/components/experiment/ExperimentStatusBadge.vue'
import BaseStatus from '@/components/common/BaseStatus.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import ExperimentLoadError from '@/components/experiment/ExperimentLoadError.vue'
import ExperimentPageShell from '@/components/experiment/ExperimentPageShell.vue'
import RetroCoaching from '@/components/experiment/RetroCoaching.vue'
import RecordAsExperience from '@/components/experiment/RecordAsExperience.vue'
import RetroGuideCard from '@/components/experiment/RetroGuideCard.vue'
import RetroForm from '@/components/experiment/RetroForm.vue'
import DraftNotice from '@/components/common/DraftNotice.vue'
import DraftSavedStatus from '@/components/common/DraftSavedStatus.vue'
import { DRAFT_LEAVE_MESSAGE, DRAFT_LEAVE_TITLE } from '@/composables/useDraft'
import { useExperimentRetro } from '@/features/experiment/composables/useExperimentRetro'

// S-15 회고 작성. 읽기·저장·AI 코칭은 useExperimentRetro 가 맡고 이 파일은 화면을 조립한다.
// Figma 는 왼쪽에 회고 폼(756), 오른쪽(420)에 "저장 후" 영역(완료 안내·AI 코칭·이동 버튼)을 둔다. 저장하기 전에는 오른쪽에 코칭 질문(RetroGuideCard)을 둔다.
// 알림에서 ?aiJobId= 로 들어온 완료 실험(viewOnly)은 폼과 완료 안내 없이 저장된 코칭 결과와 이동 버튼만 보여 준다.
const router = useRouter()
const retro = useExperimentRetro()
const {
  id,
  ai,
  aiError,
  coaching,
  experiment,
  loading,
  error,
  form,
  fieldErrors,
  formError,
  requestId,
  saving,
  saved,
  conflict,
  viewOnly,
} = retro

const toShare = () => router.push({ name: 'PostNew', query: { experimentId: id.value } })
</script>

<template>
  <ExperimentPageShell
    :back-to="{ name: 'ExperimentDetail', params: { id } }"
    back-label="실험 상세"
  >
    <!-- 제목과 설명은 불러오는 동안에도 보인다. -->
    <BasePageHeader
      v-if="(loading && !experiment) || (!error && experiment)"
      title="회고 작성"
      :description="
        viewOnly
          ? '저장한 회고에 대한 AI 코칭이에요.'
          : '돌아보고 저장하면 실험이 완료되고, 분석이 다시 돌아가요.'
      "
    />

    <!-- 계획 요약, 회고 폼, 코칭 질문 순서를 실제 화면과 같게 둔다. -->
    <BaseSkeletonArea v-if="loading && !experiment" class="flex flex-col gap-6">
      <BaseSkeleton shape="block" size-class="h-40 md:h-22" />
      <div class="flex flex-col items-start gap-6 lg:flex-row">
        <div class="w-full min-w-0 lg:max-w-189 lg:flex-1">
          <BaseSkeleton shape="block" size-class="h-158 md:h-151" />
        </div>
        <BaseSkeleton shape="block" size-class="h-45 w-full lg:w-80 lg:shrink-0" />
      </div>
    </BaseSkeletonArea>

    <ExperimentLoadError v-else-if="error" :error="error" @retry="retro.load" />

    <template v-else-if="experiment">
      <section
        class="flex items-center gap-4 rounded-lg border border-line-card bg-surface-soft p-4.5"
        aria-label="실험 계획 요약"
      >
        <ExperimentStatusBadge :status="experiment.status" />
        <div class="flex min-w-0 flex-1 flex-col gap-0.75">
          <p class="m-0 text-md font-bold wrap-anywhere text-ink">
            {{ experiment.task
            }}<template v-if="experiment.budgetMinutes">
              · {{ experiment.budgetMinutes }}분</template
            >
          </p>
          <p
            v-if="experiment.expectedOutput || experiment.criterion"
            class="m-0 text-label text-ink-soft"
          >
            <template v-if="experiment.expectedOutput"
              >결과물: {{ experiment.expectedOutput }}</template
            >
            <template v-if="experiment.expectedOutput && experiment.criterion"> · </template>
            <template v-if="experiment.criterion">성공 기준: {{ experiment.criterion }}</template>
          </p>
        </div>
      </section>

      <div class="flex flex-col items-start gap-6 lg:flex-row">
        <div v-if="!viewOnly" class="flex w-full min-w-0 flex-col gap-4 lg:max-w-189 lg:flex-1">
          <DraftNotice v-if="retro.draftRestored.value" @discard="retro.discardDraft" />
          <RetroForm
            v-model="form"
            :experiment-id="id"
            :field-errors="fieldErrors"
            :form-error="formError"
            :conflict="conflict"
            :request-id="requestId"
            :saving="saving"
            :saved="saved"
            @submit="retro.save"
            @edit="retro.clearError"
            @blur="retro.validateField"
          />
          <DraftSavedStatus :saved-at="retro.draftSavedAt.value" />
        </div>

        <RetroGuideCard v-if="!saved && !viewOnly" class="w-full lg:w-80 lg:shrink-0" />

        <!-- 저장 후: 완료 안내 + AI 코칭 + 이동 버튼 -->
        <div v-if="saved || viewOnly" class="flex w-full flex-col gap-3 lg:w-105 lg:shrink-0">
          <p
            v-if="saved"
            class="m-0 flex items-center gap-2 rounded-row bg-success-50 p-3.5 text-label font-semibold text-success-600"
            role="status"
          >
            <BaseStatus mark="done">완료</BaseStatus>
            회고를 저장했어요. 분석을 다시 하는 중이에요.
          </p>

          <RetroCoaching
            :status="ai.status.value"
            :error="aiError"
            :coaching="coaching"
            :resumable="ai.stoppedWaiting.value"
            @retry="ai.retry()"
            @restart="retro.requestCoaching()"
            @cancel="ai.cancel()"
            @resume="ai.resume()"
          />

          <div class="flex flex-col gap-2">
            <BaseButton block :to="{ name: 'ExperimentCompare', params: { id } }">
              전후 비교 보기
            </BaseButton>
            <RecordAsExperience :experiment-id="id" block />
            <BaseButton variant="secondary" block @click="toShare">회고 공유하기</BaseButton>
            <BaseButton variant="ghost" block :to="{ name: 'ExperimentDetail', params: { id } }">
              실험으로 돌아가기
            </BaseButton>
          </div>
        </div>
      </div>
    </template>

    <BaseConfirm
      v-model="retro.leaveOpen.value"
      :title="DRAFT_LEAVE_TITLE"
      :message="DRAFT_LEAVE_MESSAGE"
      confirm-label="나가기"
      cancel-label="계속 쓰기"
      @confirm="retro.confirmLeave"
    />
  </ExperimentPageShell>
</template>
