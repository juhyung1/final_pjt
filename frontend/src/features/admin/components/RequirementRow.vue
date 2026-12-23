<script setup lang="ts">
import { computed } from 'vue'
import { requirementTypeLabel } from '@/api/postings'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import type { CompetencyOption } from '@/types/experience'
import type { ReviewEditForm, ReviewItem } from '@/types/requirement'
import RequirementEditForm from './RequirementEditForm.vue'

// A-02 검수 항목 한 줄(공고 상자 안): 근거 문장, "역량 · 기술 · 필수/우대" 작은 글, 오른쪽 승인과 작은 수정·제외.
// 수정 중이면 아래에 입력칸이 펼쳐진다. 처리는 한 번에 하나만 한다(busyId).
interface Props {
  item: ReviewItem
  isEditing: boolean
  isBusy: boolean
  /** 아무 카드나 처리 중이면 다른 버튼을 잠근다. */
  isAnyBusy: boolean
  error?: string
  competencies: CompetencyOption[]
  competencyError: string
}

const { item } = defineProps<Props>()
const form = defineModel<ReviewEditForm>('form', { required: true })
defineEmits<{
  (e: 'approve', item: ReviewItem): void
  (e: 'edit', item: ReviewItem): void
  (e: 'exclude', item: ReviewItem): void
  (e: 'save', item: ReviewItem): void
  (e: 'cancel'): void
}>()

/** "역량 테스트 설계 · 기술 없음 · 우대" */
const summary = computed(() =>
  [
    item.competencyName ? `역량 ${item.competencyName}` : '역량 없음',
    item.skillName ? `기술 ${item.skillName}` : '기술 없음',
    requirementTypeLabel(item.requirementType),
  ].join(' · '),
)
</script>

<template>
  <div class="flex flex-col gap-3 px-5 py-4" :aria-busy="isBusy ? 'true' : undefined">
    <div class="flex flex-col gap-3 md:flex-row md:items-center md:gap-5">
      <div class="flex min-w-0 flex-1 flex-col gap-1">
        <p class="text-body-md wrap-anywhere whitespace-pre-wrap text-ink">{{ item.quote }}</p>
        <p class="text-xs break-words text-ink-soft">{{ summary }}</p>
      </div>
      <div v-if="!isEditing" class="flex shrink-0 items-center gap-4">
        <BaseButton
          variant="secondary"
          size="sm"
          :loading="isBusy"
          :disabled="isAnyBusy && !isBusy"
          @click="$emit('approve', item)"
        >
          승인
        </BaseButton>
        <BaseTextButton size="sm" tone="muted" :disabled="isAnyBusy" @click="$emit('edit', item)"
          >수정</BaseTextButton
        >
        <BaseTextButton size="sm" tone="muted" :disabled="isAnyBusy" @click="$emit('exclude', item)"
          >제외</BaseTextButton
        >
      </div>
    </div>

    <RequirementEditForm
      v-if="isEditing"
      v-model:form="form"
      :competencies="competencies"
      :competency-error="competencyError"
      :is-busy="isBusy"
      :is-other-busy="isAnyBusy && !isBusy"
      @save="$emit('save', item)"
      @cancel="$emit('cancel')"
    />

    <p v-if="error" class="text-sm text-danger-ink" role="alert">{{ error }}</p>
  </div>
</template>
