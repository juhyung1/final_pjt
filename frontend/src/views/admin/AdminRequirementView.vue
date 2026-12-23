<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { REVIEW_STATUSES, reviewStatusLabel } from '@/api/requirements'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import ExperimentStatusTabs from '@/components/experiment/ExperimentStatusTabs.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useScrollHold } from '@/composables/useScrollHold'
import { TABLE_BOX } from '@/features/admin/adminTable'
import RequirementRow from '@/features/admin/components/RequirementRow.vue'
import { useRequirementList } from '@/features/admin/composables/useRequirementList'
import { requirementGroups } from '@/features/admin/requirementGroups'
import { useRequirementReview } from '@/features/admin/composables/useRequirementReview'

// A-02 추출 검수 (JL05, 운영자 전용). 조건·목록은 useRequirementList, 처리는 useRequirementReview 가 맡는다.
// 지금 쪽에 있는 항목을 공고별로 묶어 상자 하나에 줄로 보인다(12/23 사용자 결정).
const list = useRequirementList()
const review = useRequirementReview(list)
const { status, loading, loadError } = list
const { form } = review
// 다시 읽는 동안 목록이 뼈대로 바뀌어 문서가 짧아진다. 그동안 스크롤 자리를 지킨다.
const holdStyle = useScrollHold(useTemplateRef<HTMLElement>('screen'), loading)

// 건수는 지금 고른 탭에만 붙인다("대기 12"). 다른 탭의 건수는 받지 않는다.
const counts = computed<Record<string, number | null>>(() =>
  loading.value || loadError.value ? {} : { [status.value]: list.total.value },
)
const groups = computed(() => requirementGroups(list.items.value))
</script>

<template>
  <div ref="screen" class="flex flex-col gap-6" :style="holdStyle">
    <BasePageHeader title="추출 검수" />

    <div class="flex flex-col items-start gap-4">
      <ExperimentStatusTabs
        class="w-full"
        label="검수 상태"
        :options="REVIEW_STATUSES"
        :counts="counts"
        :model-value="status"
        @update:model-value="list.setQuery({ status: $event })"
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

    <!-- 공고마다 상자 하나라 높이가 다르다: 항목이 둘인 상자와 하나인 상자 -->
    <BaseSkeletonArea v-if="loading" class="flex flex-col gap-4">
      <BaseSkeleton shape="block" size-class="h-75 md:h-53" />
      <BaseSkeleton shape="block" size-class="h-43.5 md:h-32.5" />
    </BaseSkeletonArea>

    <LoadError v-else-if="loadError" :message="loadError.message" :request-id="loadError.requestId">
      <BaseButton variant="secondary" @click="list.load">다시 시도</BaseButton>
    </LoadError>

    <BaseEmpty
      v-else-if="!list.items.value.length"
      :title="
        status === 'PENDING' ? '검수할 항목이 없어요' : `${reviewStatusLabel(status)} 항목이 없어요`
      "
      message="처리한 항목은 목록에서 빠져요."
    />

    <div v-else class="flex flex-col gap-4">
      <section
        v-for="group in groups"
        :key="group.postingId"
        :class="TABLE_BOX"
        :aria-label="`${group.title} 검수 항목`"
      >
        <h2 class="border-b border-line px-5 py-3 text-label text-ink-soft">
          <RouterLink
            class="font-semibold break-words text-ink no-underline hover:text-primary-600"
            :to="{ name: 'PostingDetail', params: { id: group.postingId } }"
            >{{ group.title }}</RouterLink
          >
          · {{ group.company }}
        </h2>
        <ul class="flex flex-col divide-y divide-line-soft">
          <li v-for="item in group.items" :key="item.id">
            <RequirementRow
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
      </section>
    </div>

    <BasePager
      v-if="!loading && !loadError && list.lastPage.value > 0"
      :page="list.page.value"
      :total-pages="list.lastPage.value + 1"
      @change="list.setQuery({ page: $event })"
    />
  </div>
</template>
