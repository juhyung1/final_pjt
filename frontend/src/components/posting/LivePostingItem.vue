<script setup lang="ts">
import { safeUrl } from '@/api/postings'
import BaseCard from '@/components/common/BaseCard.vue'
import type { LivePosting } from '@/types/posting'
import DeadlineBadge from './DeadlineBadge.vue'

// S-19 실시간 공공기관 공고 한 건. 원문은 http(s) 주소일 때만 새 탭 링크로 연다.
interface Props {
  item: LivePosting
}

defineProps<Props>()
</script>

<template>
  <BaseCard as="article">
    <div class="flex items-start justify-between gap-3">
      <p class="flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-body-sm text-ink-soft">
        <span class="font-semibold text-ink">{{ item.institution }}</span>
        <span v-if="item.recruitType">{{ item.recruitType }}</span>
        <span v-if="item.hireTypes.length">{{ item.hireTypes.join(', ') }}</span>
        <span v-if="item.regions.length">{{ item.regions.join(', ') }}</span>
      </p>
      <DeadlineBadge :end-date="item.endDate" />
    </div>
    <h2 class="font-heading text-body-lg font-semibold break-words text-ink">
      <a
        v-if="safeUrl(item.sourceUrl)"
        class="text-ink"
        :href="safeUrl(item.sourceUrl)"
        target="_blank"
        rel="noopener noreferrer"
      >
        {{ item.title }}<span class="sr-only"> (새 탭에서 열려요)</span>
      </a>
      <template v-else>{{ item.title }}</template>
    </h2>
  </BaseCard>
</template>
