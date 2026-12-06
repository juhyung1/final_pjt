<script setup lang="ts">
import { requirementTypeLabel } from '@/api/postings'
import { reviewStatusLabel } from '@/api/requirements'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import type { CompetencyOption } from '@/types/experience'
import type { ReviewEditForm, ReviewItem } from '@/types/requirement'
import RequirementEditForm from './RequirementEditForm.vue'

// A-02 검수 카드 하나: 공고·역량·기술·구분·근거 문장과 승인·수정·제외. 처리는 한 번에 하나만 한다(busyId).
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

const typeTone = (type: string) =>
  type === 'REQUIRED' ? 'primary' : type === 'PREFERRED' ? 'success' : 'neutral'
</script>

<template>
  <BaseCard as="article" :aria-busy="isBusy ? 'true' : undefined">
    <template #header>
      <div class="flex flex-wrap items-baseline gap-2">
        <RouterLink
          class="font-medium text-primary-600"
          :to="{ name: 'PostingDetail', params: { id: item.postingId } }"
        >
          {{ item.postingTitle }}
        </RouterLink>
        <span class="text-sm text-ink-muted">{{ item.company }} · {{ item.jobRoleName }}</span>
      </div>
    </template>

    <dl class="m-0 flex flex-wrap gap-x-5 gap-y-2 text-sm">
      <div class="flex gap-2">
        <dt class="text-ink-muted">역량</dt>
        <dd class="m-0 font-medium">{{ item.competencyName || '역량 없음' }}</dd>
      </div>
      <div class="flex gap-2">
        <dt class="text-ink-muted">기술</dt>
        <dd class="m-0 font-medium">{{ item.skillName || '없음' }}</dd>
      </div>
      <div class="flex gap-2">
        <dt class="text-ink-muted">구분</dt>
        <dd class="m-0 font-medium">
          <BaseChip :tone="typeTone(item.requirementType)">
            {{ requirementTypeLabel(item.requirementType) }}
          </BaseChip>
        </dd>
      </div>
      <div v-if="item.reviewStatus !== 'PENDING'" class="flex gap-2">
        <dt class="text-ink-muted">상태</dt>
        <dd class="m-0 font-medium">{{ reviewStatusLabel(item.reviewStatus) }}</dd>
      </div>
    </dl>
    <blockquote
      class="m-0 border-l-3 border-primary-600 bg-surface-soft px-3 py-2 text-sm wrap-anywhere whitespace-pre-wrap"
    >
      {{ item.quote }}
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

    <div v-if="!isEditing" class="flex flex-wrap gap-2">
      <BaseButton
        size="sm"
        :loading="isBusy"
        :disabled="isAnyBusy && !isBusy"
        @click="$emit('approve', item)"
      >
        승인
      </BaseButton>
      <BaseButton variant="secondary" size="sm" :disabled="isAnyBusy" @click="$emit('edit', item)">
        수정
      </BaseButton>
      <BaseButton variant="danger" size="sm" :disabled="isAnyBusy" @click="$emit('exclude', item)">
        제외
      </BaseButton>
    </div>
  </BaseCard>
</template>
