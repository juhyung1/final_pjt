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
import BaseStatus from '@/components/common/BaseStatus.vue'
import { applicationLook } from '@/utils/statusMark'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSegmentedControl from '@/components/common/BaseSegmentedControl.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import { useApplicationList } from '@/features/posting/composables/useApplicationList'
import { savedPostingKey, savedPostingRoute } from '@/features/posting/savedPosting'
import DeadlineBadge from './DeadlineBadge.vue'

// S-21 오른쪽 "지원 현황"(JL19). 제목 + 상태 탭(전체·지원 예정·지원함·면접·합격·불합격, 건수 표시) + 공고 카드.
// 카드: 회사 · 제목(Jalnan 17) · 지원일(있을 때) · 메모 한 줄 · 오른쪽에 마감 칩, 상태 칩, "자소서 쓰기". 수정·삭제는 공고 상세(S-20)의 "내 공고 관리"에서 한다.
// 제목·회사·마감은 지금 공고 값이다. 점수·AI 에는 쓰지 않는다.
// 실시간 공공기관 공고는 "공공기관" 칩이 붙고 그 상세로 간다. 값은 처음 남길 때의 사본이고 "자소서 쓰기"는 없다(12/22).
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

    <!-- 이 칸은 화면 폭이 아니라 놓인 자리(내 일정 오른쪽·지원 현황 전체)에 따라 폭이 달라서 칸 폭으로 높이를 고른다 -->
    <div v-if="loading && items.length === 0" class="@container">
      <BaseSkeletonList item-class="h-52 @xs:h-41 @xl:h-27.5" />
    </div>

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
          :key="savedPostingKey(item)"
          class="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-line-card bg-surface p-5"
        >
          <div class="flex min-w-0 flex-1 basis-48 flex-col gap-1">
            <p class="flex flex-wrap items-center gap-2 text-xs break-words text-text-muted">
              <span class="min-w-0">{{ item.company }}</span>
              <BaseChip v-if="item.livePostingId" tone="neutral">공공기관</BaseChip>
            </p>
            <h3 class="font-heading text-title-sm break-words text-ink">
              <RouterLink class="text-ink no-underline" :to="savedPostingRoute(item)">
                {{ item.title }}
              </RouterLink>
            </h3>
            <p v-if="item.appliedAt" class="text-xs text-text-muted">지원일 · {{ item.appliedAt }}</p>
            <p v-if="item.memo" class="text-xs break-words text-primary-600">
              메모 · {{ item.memo }}
            </p>
          </div>
          <DeadlineBadge :end-date="item.expiresAt" :expired="item.expired" />
          <BaseStatus v-bind="applicationLook(item.status)">{{
            applicationStatusLabel(item.status)
          }}</BaseStatus>
          <BaseButton
            v-if="!item.livePostingId"
            variant="ghost"
            size="sm"
            :to="{ name: 'CoverLetter', params: { id: String(item.postingId) } }"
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
