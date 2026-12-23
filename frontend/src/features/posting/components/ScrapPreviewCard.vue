<script setup lang="ts">
import { useId } from 'vue'
import { RouterLink } from 'vue-router'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import DeadlineBadge from '@/components/posting/DeadlineBadge.vue'
import { useScrapPreview } from '../composables/useScrapPreview'
import { savedPostingKey, savedPostingRoute } from '../savedPosting'

// 공고 검색(S-19) 필터 칸 위 "내 관심 공고" 블록(12/21 QA, 사용자 결정). Figma 에 없는 임시 화면이다.
// 데스크톱(lg)은 최근 저장한 5개(회사·제목·마감 칩, 누르면 공고 상세)와 "전체 보기 →",
// 좁은 화면은 결과 목록을 밀어내지 않게 머리 줄(제목·개수·전체 보기)만 둔다. 행 모양은 홈 "관심 공고" 카드를 따른다.
const { items, total, isLoading, error, load } = useScrapPreview()
const titleId = useId()
</script>

<template>
  <BaseCard as="section" gap="tight" class="w-full" :aria-labelledby="titleId">
    <div class="flex items-center gap-2">
      <h2 :id="titleId" class="mr-auto font-heading text-title-sm text-ink">
        내 관심 공고<span v-if="total" class="ml-1.5 text-ink-soft">{{ total }}</span>
      </h2>
      <RouterLink
        :to="{ name: 'ScrapList' }"
        class="text-sm font-semibold text-primary-600 no-underline hover:underline"
      >
        전체 보기 →
      </RouterLink>
    </div>
    <div class="max-lg:hidden">
      <BaseSkeletonList v-if="isLoading && !items.length" item-class="h-13.5" gap-class="gap-1" />
      <p v-else-if="error" class="text-sm text-danger-ink" role="alert">
        {{ error }} <BaseTextButton @click="load">다시 시도</BaseTextButton>
      </p>
      <ul v-else-if="items.length" class="flex flex-col gap-1">
        <li v-for="item in items" :key="savedPostingKey(item)">
          <RouterLink
            :to="savedPostingRoute(item)"
            class="flex items-center gap-2 rounded-md px-2 py-1.5 no-underline transition-colors duration-fast ease-out-soft hover:bg-neutral-100"
          >
            <span class="flex min-w-0 flex-1 flex-col">
              <span v-if="item.company" class="truncate text-xs text-ink-soft">{{
                item.company
              }}</span>
              <span class="truncate text-sm font-semibold text-ink">{{ item.title }}</span>
            </span>
            <DeadlineBadge :end-date="item.expiresAt" :expired="item.expired" />
          </RouterLink>
        </li>
      </ul>
      <p v-else class="text-sm text-ink-soft">
        아직 저장한 공고가 없어요. 공고의 책갈피를 누르면 여기에 모여요.
      </p>
    </div>
  </BaseCard>
</template>
