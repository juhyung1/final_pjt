<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import { viewTransitionName } from '@/composables/useViewTransition'
import type { Experiment } from '@/types/experiment'

// S-14 제목 줄(12/23 디자인 v2): 왼쪽에 직무와 할 일(제목), 오른쪽에 상태에 맞는 버튼 하나.
//   계획: 시작하기 / 진행 중: 회고 쓰고 완료하기(S-15) / 완료: 전후 비교 보기(S-16) / 중단: 없음
// 중단·수정·삭제는 버튼 아래 작은 회색 글자다. 수정은 계획 상태에서만 보인다. 중단·삭제는 창에서 한 번 더 확인한다.
interface Props {
  experiment: Experiment
  editable: boolean
  starting: boolean
}

const { experiment } = defineProps<Props>()
defineEmits<{
  (e: 'start'): void
  (e: 'stop'): void
  (e: 'edit'): void
  (e: 'delete'): void
}>()

// 목록 카드 제목과 이어지는 화면 전환 이름(composables/useViewTransition.ts)
const vtName = computed(() => viewTransitionName('experiment', experiment.id))
</script>

<template>
  <header class="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
    <div class="flex min-w-0 flex-1 basis-70 flex-col gap-1">
      <p v-if="experiment.jobRoleName" class="text-label text-ink-soft">
        <RouterLink
          v-if="experiment.jobRoleId"
          class="text-ink-soft no-underline hover:text-primary-600"
          :to="{ name: 'JobDetail', params: { id: experiment.jobRoleId } }"
          >{{ experiment.jobRoleName }}</RouterLink
        >
        <template v-else>{{ experiment.jobRoleName }}</template>
      </p>
      <h1
        class="font-heading text-xl wrap-anywhere text-ink"
        :style="{ viewTransitionName: vtName }"
        :data-vt-name="vtName"
      >
        {{ experiment.task }}
      </h1>
    </div>
    <div class="flex flex-col items-end gap-2.5 max-sm:w-full max-sm:items-stretch">
      <BaseButton
        v-if="experiment.status === 'PLANNED'"
        :loading="starting"
        loading-text="시작 중…"
        @click="$emit('start')"
        >시작하기</BaseButton
      >
      <BaseButton
        v-else-if="experiment.status === 'IN_PROGRESS'"
        :to="{ name: 'ExperimentRetro', params: { id: experiment.id } }"
        >회고 쓰고 완료하기</BaseButton
      >
      <BaseButton
        v-else-if="experiment.status === 'COMPLETED'"
        :to="{ name: 'ExperimentCompare', params: { id: experiment.id } }"
        >전후 비교 보기</BaseButton
      >
      <div class="flex justify-end gap-4">
        <BaseTextButton
          v-if="experiment.status === 'IN_PROGRESS'"
          tone="muted"
          size="sm"
          @click="$emit('stop')"
          >중단</BaseTextButton
        >
        <BaseTextButton v-if="editable" tone="muted" size="sm" @click="$emit('edit')"
          >수정</BaseTextButton
        >
        <BaseTextButton tone="muted" size="sm" @click="$emit('delete')">삭제</BaseTextButton>
      </div>
    </div>
  </header>
</template>
