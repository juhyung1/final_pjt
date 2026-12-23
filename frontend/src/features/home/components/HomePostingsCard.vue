<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseStatus from '@/components/common/BaseStatus.vue'
import { applicationLook } from '@/utils/statusMark'
import DeadlineBadge from '@/components/posting/DeadlineBadge.vue'
import { applicationStatusLabel } from '@/api/applicationRules'
import { savedPostingRoute } from '@/features/posting/savedPosting'
import type { HomePosting } from '@/types/home'
import { daysLeft } from '@/api/postings'
import { deadlineTone } from '@/utils/deadlineTone'
import { useHomePostingInfo } from '../composables/useHomePostingInfo'
import HomeCardHeader from './HomeCardHeader.vue'

// 홈 "관심 공고"(디자인 목업 v2): 제목 옆에 전체 개수, 행마다 제목과 "회사 · 기술", 오른쪽에 내 기록 일치율.
// 일치율은 공고의 요구 역량 중 내 기록에 근거가 있는 비율이고 공고 검색 추천순과 같은 값이다. 요구 역량이 없는 공고는 숫자를 비운다.
// 마감이 5일 안이거나 지난 공고만 마감 표시를 붙인다. 지원 상태와 메모는 내가 남긴 것이 있을 때만 보이고, 고치는 곳은 공고 상세다.
interface Props {
  items: HomePosting[]
  total: number | null
}

const { items } = defineProps<Props>()
const info = useHomePostingInfo(() => items)

const subText = (item: HomePosting) =>
  [item.company, ...(info.value[item.id]?.skills ?? [])].filter(Boolean).join(' · ')
const percentOf = (item: HomePosting) =>
  item.livePostingId ? null : (info.value[item.id]?.matchPercent ?? null)
function needsDeadline(item: HomePosting): boolean {
  const left = daysLeft(item.expiresAt)
  return item.expired === true || (left !== null && (left < 0 || deadlineTone(left) !== 'neutral'))
}
</script>

<template>
  <BaseCard radius="lg" class="min-w-0">
    <HomeCardHeader
      title="관심 공고"
      :count="total"
      link-label="전체"
      :to="{ name: 'ScrapList' }"
    />
    <ul v-if="items.length" class="flex flex-col">
      <li
        v-for="item in items"
        :key="`${item.livePostingId ? 'live' : 'posting'}-${item.id}`"
        class="flex items-center gap-3 border-b border-line-soft py-3 first:pt-0 last:border-b-0 last:pb-0"
      >
        <div class="flex min-w-0 flex-1 flex-col gap-0.5">
          <RouterLink
            class="truncate text-body-md font-semibold text-ink no-underline hover:text-primary-600"
            :to="savedPostingRoute({ postingId: item.id, livePostingId: item.livePostingId })"
          >
            {{ item.title }}
          </RouterLink>
          <span class="truncate text-xs text-ink-soft">{{ subText(item) }}</span>
          <div
            v-if="item.applicationStatus || needsDeadline(item)"
            class="mt-1 flex flex-wrap gap-1.5"
          >
            <BaseStatus
              v-if="item.applicationStatus"
              v-bind="applicationLook(item.applicationStatus)"
              >{{ applicationStatusLabel(item.applicationStatus) }}</BaseStatus
            >
            <DeadlineBadge
              v-if="needsDeadline(item)"
              :end-date="item.expiresAt"
              :expired="item.expired"
            />
          </div>
          <p
            v-if="item.applicationMemo"
            class="m-0 truncate text-xs text-ink-soft"
            :title="item.applicationMemo"
          >
            메모 · {{ item.applicationMemo }}
          </p>
        </div>
        <span v-if="percentOf(item) !== null" class="flex shrink-0 flex-col items-end">
          <b class="font-component text-lg leading-tight text-ink tabular-nums"
            >{{ percentOf(item) }}%</b
          >
          <span class="text-micro text-ink-soft">기록 일치</span>
        </span>
      </li>
    </ul>
    <template v-else>
      <p class="text-label text-ink-soft">저장한 관심 공고가 없어요.</p>
      <div>
        <BaseButton variant="secondary" :to="{ name: 'PostingList' }">공고 둘러보기</BaseButton>
      </div>
    </template>
  </BaseCard>
</template>
