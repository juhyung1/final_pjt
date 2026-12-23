<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { REVIEW_STATUSES, reviewStatusLabel } from '@/api/requirements'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSegmentedControl from '@/components/common/BaseSegmentedControl.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useScrollHold } from '@/composables/useScrollHold'
import AdminTabs from '@/features/admin/components/AdminTabs.vue'
import RequirementCard from '@/features/admin/components/RequirementCard.vue'
import { useRequirementList } from '@/features/admin/composables/useRequirementList'
import { useRequirementReview } from '@/features/admin/composables/useRequirementReview'

// A-02 추출 검수 (JL05, 운영자 전용). 조건·목록은 useRequirementList, 카드 처리는 useRequirementReview 가 맡는다.
const list = useRequirementList()
const review = useRequirementReview(list)
const { status, loading, loadError } = list
const { form } = review
// 다시 읽는 동안 목록이 뼈대로 바뀌어 문서가 짧아진다. 그동안 스크롤 자리를 지킨다.
const holdStyle = useScrollHold(useTemplateRef<HTMLElement>('screen'), loading)

// Figma 상태 탭("대기 12")처럼 지금 고른 탭에만 건수를 붙인다.
const statusOptions = computed(() =>
  REVIEW_STATUSES.map((s) =>
    s.value === status.value && !loading.value && !loadError.value
      ? { ...s, count: list.total.value }
      : { value: s.value, label: s.label },
  ),
)
</script>

<template>
  <div ref="screen" class="flex flex-col gap-6" :style="holdStyle">
    <BasePageHeader title="추출 검수" />

    <AdminTabs />

    <div class="flex flex-wrap items-center gap-4">
      <BaseSegmentedControl
        tone="dark"
        :options="statusOptions"
        :model-value="status"
        label="검수 상태"
        @select="list.setQuery({ status: $event })"
      />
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
    </div>

    <BaseSkeletonList v-if="loading" item-class="h-51 md:h-41.5" gap-class="gap-4" />

    <LoadError v-else-if="loadError" :message="loadError.message" :request-id="loadError.requestId">
      <BaseButton variant="secondary" @click="list.load">다시 시도</BaseButton>
    </LoadError>

    <BaseEmpty
      v-else-if="!list.items.value.length"
      :title="
        status === 'PENDING' ? '검수할 항목이 없어요' : `${reviewStatusLabel(status)} 항목이 없어요`
      "
      message="처리한 카드는 목록에서 빠져요."
    />

    <ul v-else class="flex flex-col gap-4">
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
