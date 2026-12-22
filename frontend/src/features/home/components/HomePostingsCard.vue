<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseIcon from '@/components/common/BaseIcon.vue'
import DeadlineBadge from '@/components/posting/DeadlineBadge.vue'
import { applicationStatusLabel } from '@/api/applicationRules'
import { savedPostingRoute } from '@/features/posting/savedPosting'
import type { HomePosting } from '@/types/home'
import HomeCardHeader from './HomeCardHeader.vue'

// 홈 "관심 공고"(Figma): 공고 행(회사, 제목, 오른쪽에 마감 칩 + 별 표시). "전체 N개 →" 는 관심 공고 목록으로 간다.
// 내 공고 관리에 같은 공고가 있으면 지원 상태 칩과 메모 한 줄을 함께 보여 준다(홈 응답의 applicationStatus·applicationMemo).
// 홈은 보여 주기만 한다. 상태·메모를 고치는 곳은 공고 상세의 "내 공고 관리"다. 메모는 한 줄로 줄이고 전체는 마우스를 올리면(title) 보인다.
interface Props {
  items: HomePosting[]
  total: number | null
}

defineProps<Props>()
</script>

<template>
  <BaseCard radius="lg" class="min-w-0 flex-1 self-stretch" data-tour="home-postings">
    <HomeCardHeader
      title="관심 공고"
      :link-label="total ? `전체 ${total}개 →` : '전체 보기 →'"
      :to="{ name: 'ScrapList' }"
    />
    <ul v-if="items.length" class="flex flex-col gap-3">
      <li
        v-for="item in items"
        :key="`${item.livePostingId ? 'live' : 'posting'}-${item.id}`"
        class="flex items-center gap-4 rounded-lg border border-line px-3.5 py-3"
      >
        <div class="flex min-w-0 flex-1 flex-col gap-1">
          <div
            v-if="item.company || item.applicationStatus"
            class="flex min-w-0 items-center gap-2"
          >
            <BaseChip v-if="item.applicationStatus" class="shrink-0">{{
              applicationStatusLabel(item.applicationStatus)
            }}</BaseChip>
            <span v-if="item.company" class="truncate text-xs text-ink-soft">{{
              item.company
            }}</span>
          </div>
          <RouterLink
            class="truncate text-md text-ink no-underline"
            :to="savedPostingRoute({ postingId: item.id, livePostingId: item.livePostingId })"
          >
            {{ item.title }}
          </RouterLink>
          <p
            v-if="item.applicationMemo"
            class="m-0 truncate text-xs text-ink-soft"
            :title="item.applicationMemo"
          >
            메모 · {{ item.applicationMemo }}
          </p>
        </div>
        <DeadlineBadge :end-date="item.expiresAt" :expired="item.expired" />
        <span class="text-amber-400"><BaseIcon name="star" label="관심 공고" /></span>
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
