<script setup lang="ts">
import {
  APPLICATION_NOTE,
  APPLICATION_PAGE_SIZE,
  APPLICATION_STATUS_FILTERS,
  applicationErrorMessage,
  applicationStatusLabel,
  updatedAtText,
} from '@/api/applications'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import { useApplicationList } from '@/features/posting/composables/useApplicationList'
import DeadlineBadge from './DeadlineBadge.vue'

// S-21 "지원 현황" 탭 (JL19). 내가 공고마다 남긴 지원 상태를 상태별로 거르고(전체·지원 예정·지원 완료·면접·합격·불합격)
// 수정이 최근인 순서로 쪽을 넘기며 본다. 수정·삭제는 공고 상세(S-20)의 "내 공고 관리"에서 한다.
// 제목·회사·마감은 지금 공고 값이다(관심 공고처럼 저장 때의 복사본이 아니다). 점수·AI 에는 쓰지 않는다.
const list = useApplicationList()
const { loading, error, items, total, page, status, totalPages } = list
</script>

<template>
  <section class="flex flex-col gap-4" aria-label="지원 현황">
    <p class="text-body-sm text-ink-muted">{{ APPLICATION_NOTE }}</p>

    <div class="flex flex-wrap gap-2" role="group" aria-label="지원 상태로 거르기">
      <BaseButton
        v-for="f in APPLICATION_STATUS_FILTERS"
        :key="f.value"
        size="sm"
        :variant="status === f.value ? 'primary' : 'secondary'"
        :aria-pressed="status === f.value"
        @click="list.selectStatus(f.value)"
      >
        {{ f.label }}
      </BaseButton>
    </div>

    <div v-if="loading && items.length === 0" class="flex justify-center p-6"><BaseSpinner /></div>

    <p
      v-else-if="error"
      class="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-row border border-danger-line bg-white px-4 py-3 text-body-sm text-danger-ink"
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
      <RouterLink class="text-primary" to="/postings">공고 검색하기</RouterLink>
    </BaseEmpty>

    <template v-else>
      <ul class="flex flex-col gap-3" :aria-busy="loading || undefined">
        <li v-for="item in items" :key="item.id">
          <BaseCard>
            <p class="text-body-sm break-words text-ink-soft">{{ item.company }}</p>
            <h2 class="font-heading text-title-sm font-semibold break-words text-ink">
              <RouterLink class="text-ink no-underline" :to="`/postings/${item.postingId}`">
                {{ item.title }}
              </RouterLink>
            </h2>
            <p class="flex flex-wrap items-center gap-x-3 gap-y-1 text-body-sm text-ink-soft">
              <BaseChip>{{ applicationStatusLabel(item.status) }}</BaseChip>
              <span v-if="item.appliedAt">지원일 {{ item.appliedAt }}</span>
              <DeadlineBadge :end-date="item.expiresAt" :expired="item.expired" />
              <span v-if="item.updatedAt">수정 {{ updatedAtText(item.updatedAt) }}</span>
            </p>
            <p v-if="item.memo" class="text-body-sm break-words whitespace-pre-wrap text-ink">
              메모: {{ item.memo }}
            </p>
          </BaseCard>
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
