<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import type { Experiment } from '@/types/experiment'
import ExperimentStatusBadge from './ExperimentStatusBadge.vue'

// S-14 제목 줄: 상태 배지·직무 링크·할 일, 수정(계획 상태일 때만)·삭제 버튼.
interface Props {
  experiment: Experiment
  editable: boolean
}

defineProps<Props>()
defineEmits<{ (e: 'edit'): void; (e: 'delete'): void }>()
</script>

<template>
  <header class="flex flex-wrap items-start justify-between gap-3">
    <div class="min-w-0 flex-1 basis-64">
      <p class="mb-2 flex flex-wrap items-center gap-2 text-body-sm">
        <ExperimentStatusBadge :status="experiment.status" />
        <RouterLink
          v-if="experiment.jobRoleId"
          class="text-primary"
          :to="{ name: 'JobDetail', params: { id: experiment.jobRoleId } }"
        >
          {{ experiment.jobRoleName || '직무 보기' }}
        </RouterLink>
      </p>
      <h1 class="font-heading text-title-md font-bold break-words text-ink">
        {{ experiment.task }}
      </h1>
    </div>
    <div class="flex gap-2 max-sm:w-full max-sm:*:flex-1">
      <BaseButton v-if="editable" variant="secondary" @click="$emit('edit')">수정</BaseButton>
      <BaseButton variant="danger" @click="$emit('delete')">삭제</BaseButton>
    </div>
  </header>
</template>
