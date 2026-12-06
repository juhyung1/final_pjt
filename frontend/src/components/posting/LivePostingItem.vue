<script setup lang="ts">
import { safeUrl } from '@/api/postings'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import type { LivePosting } from '@/types/posting'
import DeadlineBadge from './DeadlineBadge.vue'

// S-19 실시간 공공기관 공고 한 건(등록 공고 카드와 같은 틀). 원문은 http(s) 주소일 때만 새 탭 링크로 열고,
// 서버가 "." 같은 값을 주는 공고(예: 한전KDN)는 링크 없이 제목만 보여 준다.
interface Props {
  item: LivePosting
}

defineProps<Props>()
</script>

<template>
  <BaseCard as="article" padding="md" gap="tight">
    <div class="flex flex-wrap items-center gap-2">
      <span class="text-label font-semibold text-ink-soft">{{ item.institution }}</span>
      <BaseChip v-if="item.recruitType">{{ item.recruitType }}</BaseChip>
      <BaseChip v-for="type in item.hireTypes" :key="type" tone="neutral">{{ type }}</BaseChip>
      <BaseChip v-for="region in item.regions" :key="region" tone="neutral">{{ region }}</BaseChip>
      <DeadlineBadge class="ml-auto" :end-date="item.endDate" />
    </div>
    <h2 class="font-heading text-lg break-words text-ink">
      <a
        v-if="safeUrl(item.sourceUrl)"
        class="text-ink no-underline hover:underline"
        :href="safeUrl(item.sourceUrl)"
        target="_blank"
        rel="noopener noreferrer"
      >
        {{ item.title }}<span class="sr-only"> (새 탭에서 열려요)</span>
      </a>
      <template v-else>{{ item.title }}</template>
    </h2>
    <p v-if="!safeUrl(item.sourceUrl)" class="text-xs text-ink-muted">원문 링크가 없는 공고예요.</p>
  </BaseCard>
</template>
