<script setup lang="ts">
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import LoadingSwap from '@/components/common/LoadingSwap.vue'
import ExperimentDetailHeader from '@/components/experiment/ExperimentDetailHeader.vue'
import ExperimentPlanCard from '@/components/experiment/ExperimentPlanCard.vue'
import ExperimentFormModal from '@/components/experiment/ExperimentFormModal.vue'
import ExperimentLoadError from '@/components/experiment/ExperimentLoadError.vue'
import ExperimentPageShell from '@/components/experiment/ExperimentPageShell.vue'
import ExperimentProgressCard from '@/components/experiment/ExperimentProgressCard.vue'
import ExperimentRetroCard from '@/components/experiment/ExperimentRetroCard.vue'
import ExperimentStopModal from '@/components/experiment/ExperimentStopModal.vue'
import { useExperimentDetail } from '@/features/experiment/composables/useExperimentDetail'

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
</script>

<template>
  <ExperimentPageShell :back-to="{ name: 'ExperimentList' }" back-label="실험 목록">
    <LoadingSwap :loading="loading && !experiment" class="flex w-full flex-col gap-6">
      <template #skeleton>
        <BaseSkeletonArea class="flex flex-col gap-6">
          <div class="flex flex-col gap-2">
            <BaseSkeleton size-class="h-5 w-40" />
            <BaseSkeleton size-class="h-34.75 w-full md:h-11.25 md:w-2/3" />
          </div>
          <div class="flex flex-col gap-5 lg:flex-row lg:items-start">
            <BaseSkeleton shape="block" size-class="h-59.5 lg:w-64 lg:flex-none" />
            <BaseSkeleton shape="block" size-class="h-54 md:h-41 lg:min-w-0 lg:flex-1" />
          </div>
        </BaseSkeletonArea>
      </template>

      <ExperimentLoadError v-if="error" :error="error" @retry="detail.load" />

      <template v-else-if="experiment">
        <ExperimentDetailHeader
          :experiment="experiment"
          :editable="editable"
          :starting="starting"
          @start="detail.start"
          @stop="detail.askStop"
          @edit="editOpen = true"
          @delete="detail.askDelete"
        />

        <p
          v-if="actionError"
          class="rounded-row border border-danger-line bg-danger-50 px-4 py-3 text-sm text-danger-ink"
          role="alert"
        >
          {{ actionError }}
        </p>

        <div class="flex flex-col gap-5 lg:flex-row lg:items-start">
          <ExperimentProgressCard class="lg:w-64 lg:shrink-0" :experiment="experiment" />
          <div class="flex min-w-0 flex-1 flex-col gap-5">
            <ExperimentPlanCard :experiment="experiment" />
            <ExperimentRetroCard
              v-if="experiment.status === 'COMPLETED'"
              :experiment="experiment"
            />
          </div>
        </div>
      </template>
    </LoadingSwap>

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
      title="이 실험을 지울까요?"
      message="완료한 실험이면 회고도 함께 지워져요."
      confirm-label="삭제"
      danger
      :loading="deleting"
      loading-text="삭제 중…"
      :error="deleteError"
      @confirm="detail.remove"
    />
  </ExperimentPageShell>
</template>
