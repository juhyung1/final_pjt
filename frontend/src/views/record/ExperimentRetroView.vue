<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import ExperimentLoadError from '@/components/experiment/ExperimentLoadError.vue'
import ExperimentPageShell from '@/components/experiment/ExperimentPageShell.vue'
import RetroCoaching from '@/components/experiment/RetroCoaching.vue'
import RetroForm from '@/components/experiment/RetroForm.vue'
import { useExperimentRetro } from '@/features/experiment/composables/useExperimentRetro'

// S-15 회고 작성. 읽기·저장·AI 코칭은 useExperimentRetro 가 맡고 이 파일은 화면을 조립한다.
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
} = retro

const toDetail = () => router.push({ name: 'ExperimentDetail', params: { id: id.value } })
const toShare = () => router.push({ name: 'PostNew', query: { experimentId: id.value } })
const toCompare = () => router.push({ name: 'ExperimentCompare', params: { id: id.value } })
</script>

<template>
  <ExperimentPageShell
    :back-to="{ name: 'ExperimentDetail', params: { id } }"
    back-label="← 실험 상세"
  >
    <div v-if="loading && !experiment" class="flex justify-center p-10">
      <BaseSpinner size="lg" />
    </div>

    <ExperimentLoadError v-else-if="error" :error="error" @retry="retro.load" />

    <template v-else-if="experiment">
      <header>
        <h1 class="font-heading text-display font-bold text-ink">회고 작성</h1>
        <p class="mt-2 flex flex-col gap-1">
          <span class="font-medium break-words">{{ experiment.task }}</span>
          <span class="text-body-sm text-ink-muted">
            {{ experiment.jobRoleName }}<template v-if="experiment.jobRoleName"> · </template
            >{{ experiment.budgetMinutes }}분
          </span>
        </p>
      </header>

      <!-- 저장 전: 입력 폼 -->
      <BaseCard v-if="!saved">
        <RetroForm
          v-model="form"
          :experiment-id="id"
          :field-errors="fieldErrors"
          :form-error="formError"
          :conflict="conflict"
          :request-id="requestId"
          :saving="saving"
          @submit="retro.save"
          @cancel="toDetail"
          @edit="retro.clearError"
        />
      </BaseCard>

      <!-- 저장 후: 완료 안내 + AI 코칭 -->
      <template v-else>
        <p class="rounded-row bg-success-soft px-4 py-3 text-success-ink" role="status">
          회고를 저장했어요. 실험이 완료됐어요.
        </p>

        <RetroCoaching
          :status="ai.status.value"
          :error="aiError"
          :coaching="coaching"
          @retry="ai.retry()"
        />

        <div class="flex flex-wrap justify-end gap-2">
          <BaseButton variant="secondary" @click="toDetail">실험으로 돌아가기</BaseButton>
          <BaseButton variant="secondary" @click="toShare">후기 공유하기</BaseButton>
          <BaseButton @click="toCompare">전후 비교 보기</BaseButton>
        </div>
      </template>
    </template>
  </ExperimentPageShell>
</template>
