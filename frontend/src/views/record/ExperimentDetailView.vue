<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import ExperimentDetailHeader from '@/components/experiment/ExperimentDetailHeader.vue'
import ExperimentFacts from '@/components/experiment/ExperimentFacts.vue'
import ExperimentFormModal from '@/components/experiment/ExperimentFormModal.vue'
import ExperimentLoadError from '@/components/experiment/ExperimentLoadError.vue'
import ExperimentPageShell from '@/components/experiment/ExperimentPageShell.vue'
import ExperimentStatusPanel from '@/components/experiment/ExperimentStatusPanel.vue'
import ExperimentStopModal from '@/components/experiment/ExperimentStopModal.vue'
import { useExperimentDetail } from '@/features/experiment/composables/useExperimentDetail'
import type { FactRow } from '@/features/experiment/types/view'

// S-14 실험 상세. 계획을 보여 주고 상태에 따라 시작·중단·회고 쓰고 완료·전후 비교로 이어 준다.
// 읽기·시작·중단·삭제는 useExperimentDetail 이 맡고 이 파일은 화면을 조립한다.
const detail = useExperimentDetail()
const {
  experiment,
  loading,
  error,
  actionError,
  editable,
  confirmOpen,
  stopOpen,
  editOpen,
  starting,
  stopping,
  stopError,
  deleting,
  deleteError,
} = detail

const planRows = computed<FactRow[]>(() =>
  experiment.value
    ? [
        { label: '시간', value: `${experiment.value.budgetMinutes}분`, emptyText: '' },
        {
          label: '기대 결과물',
          value: experiment.value.expectedOutput,
          emptyText: '적지 않았어요',
        },
        { label: '판단 기준', value: experiment.value.criterion, emptyText: '적지 않았어요' },
      ]
    : [],
)
</script>

<template>
  <ExperimentPageShell :back-to="{ name: 'ExperimentList' }" back-label="← 실험 목록">
    <div v-if="loading && !experiment" class="flex justify-center p-10">
      <BaseSpinner size="lg" />
    </div>

    <ExperimentLoadError v-else-if="error" :error="error" @retry="detail.load" />

    <template v-else-if="experiment">
      <ExperimentDetailHeader
        :experiment="experiment"
        :editable="editable"
        @edit="editOpen = true"
        @delete="detail.askDelete"
      />

      <p
        v-if="actionError"
        class="rounded-row border border-danger-line bg-white px-4 py-3 text-body-sm text-danger-ink"
        role="alert"
      >
        {{ actionError }}
      </p>

      <BaseCard title="계획"><ExperimentFacts :rows="planRows" /></BaseCard>

      <ExperimentStatusPanel
        :experiment="experiment"
        :starting="starting"
        @start="detail.start"
        @stop="detail.askStop"
      />
    </template>

    <ExperimentFormModal
      v-model="editOpen"
      :experiment="experiment"
      @saved="detail.onEdited"
      @conflict="detail.onEditConflict"
    />

    <ExperimentStopModal
      v-model="stopOpen"
      :loading="stopping"
      :error="stopError"
      @confirm="detail.stop"
    />

    <BaseConfirm
      v-model="confirmOpen"
      title="이 실험을 삭제할까요?"
      :message="
        experiment?.status === 'COMPLETED'
          ? '삭제하면 되돌릴 수 없어요.\n작성한 회고도 함께 지워져요.'
          : '삭제하면 되돌릴 수 없어요.'
      "
      confirm-label="삭제"
      danger
      :loading="deleting"
      :error="deleteError"
      @confirm="detail.remove"
    />
  </ExperimentPageShell>
</template>
