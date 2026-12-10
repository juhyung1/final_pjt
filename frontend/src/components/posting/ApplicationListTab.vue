<script setup lang="ts">
import { computed } from 'vue'
import {
  APPLICATION_PAGE_SIZE,
  APPLICATION_STATUS_FILTERS,
  applicationErrorMessage,
  applicationStatusLabel,
} from '@/api/applications'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSegmentedControl from '@/components/common/BaseSegmentedControl.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import { useApplicationList } from '@/features/posting/composables/useApplicationList'
import DeadlineBadge from './DeadlineBadge.vue'

// S-21 오른쪽 "지원 현황"(JL19). 제목 + 상태 탭(전체·지원 예정·지원함·면접·합격·불합격, 건수 표시) + 공고 카드.
// 카드: 회사 · 제목(Jalnan 17) · 지원일(있을 때) · 메모 한 줄 · 오른쪽에 마감 칩, 상태 칩, "자소서 쓰기". 수정·삭제는 공고 상세(S-20)의 "내 공고 관리"에서 한다.
// 제목·회사·마감은 지금 공고 값이다. 점수·AI 에는 쓰지 않는다.
const list = useApplicationList()
const { loading, error, items, total, page, status, totalPages, counts } = list

const options = computed(() =>
  APPLICATION_STATUS_FILTERS.map((f) => ({
    value: f.value,
    label: f.label,
    count: counts.value[f.value],
  })),
)
</script>

<template>
  <section class="flex min-w-0 flex-1 flex-col gap-3" aria-label="지원 현황">
    <h2 class="font-heading text-title-lg text-ink">지원 현황</h2>
    <BaseSegmentedControl
      label="지원 상태로 거르기"
      :options="options"
      :model-value="status"
      @select="list.selectStatus"
    />

    <div v-if="loading && items.length === 0" class="flex justify-center p-6"><BaseSpinner /></div>

    <p
      v-else-if="error"
      class="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-row border border-danger-line bg-white px-4 py-3 text-sm text-danger-ink"
      role="alert"
    >
      {{ applicationErrorMessage(error) }}
      <BaseButton variant="secondary" size="sm" @click="list.load">다시 시도</BaseButton>
    </p>

    <BaseEmpty
      v-else-if="items.length === 0"
      :message="
        status
          ? `'${applicationStatusLabel(status)}' 상태인 공고가 없어요.`
          : '아직 지원 상태를 남긴 공고가 없어요.'
      "
    >
      <BaseButton v-if="status" variant="secondary" @click="list.selectStatus('')">
        전체 보기
      </BaseButton>
      <BaseButton v-else to="/postings">공고 검색하기</BaseButton>
    </BaseEmpty>

    <template v-else>
      <ul class="flex flex-col gap-3.5" :aria-busy="loading || undefined">
        <li
          v-for="item in items"
          :key="item.id"
          class="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-line-card bg-surface p-5"
        >
          <div class="flex min-w-0 flex-1 basis-48 flex-col gap-1">
            <p class="text-xs break-words text-text-muted">{{ item.company }}</p>
            <h3 class="font-heading text-title-sm break-words text-ink">
              <RouterLink class="text-ink no-underline" :to="`/postings/${item.postingId}`">
                {{ item.title }}
              </RouterLink>
            </h3>
            <p v-if="item.appliedAt" class="text-xs text-text-muted">지원일 · {{ item.appliedAt }}</p>
            <p v-if="item.memo" class="text-xs break-words text-primary-600">
              메모 · {{ item.memo }}
            </p>
          </div>
          <DeadlineBadge :end-date="item.expiresAt" :expired="item.expired" />
          <BaseChip>{{ applicationStatusLabel(item.status) }}</BaseChip>
          <BaseButton
            variant="ghost"
            size="sm"
            :to="{ name: 'CoverLetter', params: { id: item.postingId } }"
          >
            자소서 쓰기
          </BaseButton>
        </li>
      </ul>

      <BasePager
        v-if="total > APPLICATION_PAGE_SIZE"
        :page="page"
        :total-pages="totalPages"
        @change="list.goToPage"
      />
    </template>
  </section>
</template>
