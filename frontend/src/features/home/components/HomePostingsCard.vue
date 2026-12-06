<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseIcon from '@/components/common/BaseIcon.vue'
import DeadlineBadge from '@/components/posting/DeadlineBadge.vue'
import type { HomePosting } from '@/types/home'
import HomeCardHeader from './HomeCardHeader.vue'

// 홈 "관심 공고"(Figma): 공고 행(회사, 제목, 오른쪽에 마감 칩 + 별 표시). "전체 N개 →" 는 관심 공고 목록으로 간다.
// 지원 상태 칩("지원 예정"·"지원 완료")과 메모 줄은 홈 응답에 없어 그리지 않는다(백엔드 필요).
interface Props {
  items: HomePosting[]
  total: number | null
}

defineProps<Props>()
</script>

<template>
  <BaseCard radius="lg" class="min-w-0 flex-1 self-stretch">
    <HomeCardHeader
      title="관심 공고"
      :link-label="total ? `전체 ${total}개 →` : '전체 보기 →'"
      :to="{ name: 'ScrapList' }"
    />
    <ul v-if="items.length" class="flex flex-col gap-3">
      <li
        v-for="item in items"
        :key="item.id"
        class="flex items-center gap-4 rounded-lg border border-line px-3.5 py-3"
      >
        <RouterLink
          class="flex min-w-0 flex-1 flex-col gap-1 no-underline"
          :to="{ name: 'PostingDetail', params: { id: String(item.id) } }"
        >
          <span v-if="item.company" class="truncate text-xs text-ink-soft">{{ item.company }}</span>
          <span class="truncate text-md text-ink">{{ item.title }}</span>
        </RouterLink>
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
