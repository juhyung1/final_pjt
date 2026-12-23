<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import { useRoutePrefetch } from '@/composables/useRoutePrefetch'
import { markViewTransition, viewTransitionName } from '@/composables/useViewTransition'
import ScrapHeartButton from '@/features/posting/components/ScrapHeartButton.vue'
import { tagSummary } from '@/features/posting/postingView'
import type { LivePosting } from '@/types/posting'
import DeadlineBadge from './DeadlineBadge.vue'

// S-19 실시간 공공기관 공고 한 건(등록 공고 카드와 같은 틀). 카드 어디를 눌러도 앱 안 상세(/postings/live/:id)로 간다.
// 원문 링크는 상세의 "원문 보기"에 있다. 하트는 등록 공고 카드와 같다.
// 고용 형태가 둘 이상이면 "정규직 외 1개"로 줄인다. 지역은 등록 공고에 없는 값이라 카드에서 빼고 필터·상세에서만 보여 준다(12/23).
interface Props {
  item: LivePosting
}

const { item } = defineProps<Props>()

const detailTo = computed(() => ({ name: 'LivePostingDetail', params: { id: String(item.id) } }))
const { prefetch } = useRoutePrefetch()
function onOpen(e: MouseEvent) {
  markViewTransition(
    e.currentTarget as Element,
    viewTransitionName('posting', `live-${item.id}`),
    'LivePostingDetail',
  )
}
</script>

<template>
  <BaseCard
    as="article"
    padding="md"
    gap="tight"
    class="relative transition duration-fast ease-out-soft hover:-translate-y-0.5 hover:shadow-sm has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary-600"
    @mouseenter="prefetch(detailTo)"
    @focusin="prefetch(detailTo)"
  >
    <div class="flex items-start gap-2">
      <div class="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        <span class="min-w-0 text-label font-semibold wrap-anywhere text-ink-soft">{{
          item.institution
        }}</span>
        <BaseChip v-if="item.recruitType">{{ item.recruitType }}</BaseChip>
        <BaseChip v-if="item.hireTypes.length" tone="neutral">
          {{ tagSummary(item.hireTypes) }}
        </BaseChip>
      </div>
      <div class="flex shrink-0 items-center gap-1">
        <DeadlineBadge :end-date="item.endDate" />
        <ScrapHeartButton
          class="-my-2.5 -mr-2.5"
          :posting="{ kind: 'live', id: item.id, scrapId: item.scrapId }"
        />
      </div>
    </div>
    <h2 class="font-heading text-lg break-words text-ink">
      <RouterLink
        class="text-ink no-underline after:absolute after:inset-0 focus-visible:outline-none"
        :to="detailTo"
        @click="onOpen"
      >
        {{ item.title }}
      </RouterLink>
    </h2>
  </BaseCard>
</template>
