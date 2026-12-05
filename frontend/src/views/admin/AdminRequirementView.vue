<script setup lang="ts">
import { REVIEW_STATUSES, reviewStatusLabel } from '@/api/requirements'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSegmentedControl from '@/components/common/BaseSegmentedControl.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import LoadError from '@/components/record/LoadError.vue'
import RequirementCard from '@/features/admin/components/RequirementCard.vue'
import { useRequirementList } from '@/features/admin/composables/useRequirementList'
import { useRequirementReview } from '@/features/admin/composables/useRequirementReview'

// A-02 추출 검수 (JL05, 운영자 전용). 조건·목록은 useRequirementList, 카드 처리는 useRequirementReview 가 맡는다.
const list = useRequirementList()
const review = useRequirementReview(list)
const { status, loading, loadError } = list
const { form } = review
</script>

<template>
  <div class="flex flex-col gap-4">
    <BasePageHeader title="추출 검수">
      <BaseSegmentedControl
        :options="REVIEW_STATUSES"
        :model-value="status"
        label="검수 상태"
        @select="list.setQuery({ status: $event })"
      />
    </BasePageHeader>

    <p class="flex flex-wrap items-center gap-3 text-body-sm text-ink-muted">
      <span v-if="!loading && !loadError">
        {{ reviewStatusLabel(status) }} {{ list.total.value }}건
      </span>
      <BaseChip v-if="list.postingId.value" class="gap-1">
        공고 #{{ list.postingId.value }}만 보는 중
        <BaseTextButton
          size="sm"
          aria-label="공고 조건 해제"
          @click="list.setQuery({ postingId: '' })"
        >
          ×
        </BaseTextButton>
      </BaseChip>
    </p>

    <div v-if="loading" class="flex justify-center p-6"><BaseSpinner /></div>

    <LoadError v-else-if="loadError" :message="loadError.message" :request-id="loadError.requestId">
      <BaseButton variant="secondary" @click="list.load">다시 시도</BaseButton>
    </LoadError>

    <BaseEmpty
      v-else-if="!list.items.value.length"
      :message="
        status === 'PENDING' ? '검수할 항목이 없어요' : `${reviewStatusLabel(status)} 항목이 없어요`
      "
    />

    <ul v-else class="flex flex-col gap-3">
      <li v-for="item in list.items.value" :key="item.id">
        <RequirementCard
          v-model:form="form"
          :item="item"
          :is-editing="review.editingId.value === item.id"
          :is-busy="review.busyId.value === item.id"
          :is-any-busy="review.busyId.value !== null"
          :error="review.cardErrors[item.id]"
          :competencies="review.competencies.value"
          :competency-error="review.competencyError.value"
          @approve="review.approve"
          @edit="review.startEdit"
          @exclude="review.exclude"
          @save="review.saveEdit"
          @cancel="review.cancelEdit"
        />
      </li>
    </ul>

    <BasePager
      v-if="!loading && !loadError && list.lastPage.value > 0"
      :page="list.page.value"
      :total-pages="list.lastPage.value + 1"
      @change="list.setQuery({ page: $event })"
    />
  </div>
</template>
