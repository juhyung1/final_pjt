<script setup lang="ts">
import { requirementTypeLabel } from '@/api/postings'
import { reviewStatusLabel } from '@/api/requirements'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseStatus from '@/components/common/BaseStatus.vue'
import { reviewLook } from '@/utils/statusMark'
import type { CompetencyOption } from '@/types/experience'
import type { ReviewEditForm, ReviewItem } from '@/types/requirement'
import { cn } from '@/utils/cn'
import RequirementEditForm from './RequirementEditForm.vue'

// A-02 검수 카드 하나: "공고 제목 · 회사 ↗" 링크와 오른쪽 상태 칩, 근거 문장 상자,
// 역량·기술·필수/우대 칩 줄과 오른쪽 제외·수정·승인. 수정 중이면 테두리가 파랗게 바뀌고 입력칸이 펼쳐진다.
// 처리는 한 번에 하나만 한다(busyId).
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

defineProps<Props>()
const form = defineModel<ReviewEditForm>('form', { required: true })
defineEmits<{
  (e: 'approve', item: ReviewItem): void
  (e: 'edit', item: ReviewItem): void
  (e: 'exclude', item: ReviewItem): void
  (e: 'save', item: ReviewItem): void
  (e: 'cancel'): void
}>()

const typeTone = (type: string) => (type === 'REQUIRED' ? 'danger' : 'primary')
</script>

<template>
  <article
    :class="
      cn(
        'flex flex-col gap-3.5 rounded-lg border bg-surface p-5',
        isEditing ? 'border-primary-600' : 'border-line-card',
      )
    "
    :aria-busy="isBusy ? 'true' : undefined"
  >
    <div class="flex items-center justify-between gap-3">
      <RouterLink
        class="min-w-0 text-label font-semibold text-primary-600"
        :to="{ name: 'PostingDetail', params: { id: item.postingId } }"
      >
        {{ item.postingTitle }} · {{ item.company }} <span aria-hidden="true">↗</span>
      </RouterLink>
      <BaseStatus v-bind="reviewLook(item.reviewStatus)">{{
        reviewStatusLabel(item.reviewStatus)
      }}</BaseStatus>
    </div>

    <blockquote
      class="m-0 rounded-md bg-surface-soft px-3.5 py-3 text-label wrap-anywhere whitespace-pre-wrap text-ink"
    >
      “{{ item.quote }}”
    </blockquote>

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

    <div v-if="!isEditing" class="flex flex-wrap items-center justify-between gap-3">
      <dl class="m-0 flex flex-wrap items-center gap-2 text-xs">
        <dt class="text-text-muted">역량</dt>
        <dd class="m-0">
          <BaseChip tone="primary" shape="pill">{{ item.competencyName || '역량 없음' }}</BaseChip>
        </dd>
        <dt class="ml-1 text-text-muted">기술</dt>
        <dd class="m-0">
          <BaseChip tone="tag" shape="pill">{{ item.skillName || '-' }}</BaseChip>
        </dd>
        <dd class="m-0">
          <BaseChip :tone="typeTone(item.requirementType)" shape="pill">
            {{ requirementTypeLabel(item.requirementType) }}
          </BaseChip>
        </dd>
      </dl>
      <div class="flex gap-2">
        <BaseButton
          variant="danger"
          size="sm"
          :disabled="isAnyBusy"
          @click="$emit('exclude', item)"
        >
          제외
        </BaseButton>
        <BaseButton
          variant="secondary"
          size="sm"
          :disabled="isAnyBusy"
          @click="$emit('edit', item)"
        >
          수정
        </BaseButton>
        <BaseButton
          size="sm"
          :loading="isBusy"
          loading-text="승인 중…"
          :disabled="isAnyBusy && !isBusy"
          @click="$emit('approve', item)"
        >
          승인
        </BaseButton>
      </div>
    </div>
  </article>
</template>
