<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { deadlineText } from '@/api/postings'
import { dayTitle } from '@/utils/calendar'
import type { Posting } from '@/types/posting'

// S-19 달력 오른쪽 "12월 17일 마감 공고 5건" 카드(너비 360). 공고 행은 회사 · 제목 · D-n 이고 눌러서 상세로 간다.
// 실시간 공공기관 달력도 같은 카드를 쓴다(routeName 으로 갈 상세를 고른다).
interface Props {
  date: string
  items: Pick<Posting, 'id' | 'title' | 'company' | 'expiresAt'>[]
  routeName?: 'PostingDetail' | 'LivePostingDetail'
}

const { routeName = 'PostingDetail' } = defineProps<Props>()
defineEmits<{ (e: 'show-list'): void }>()
</script>

<template>
  <BaseCard padding="md" gap="md" class="self-start">
    <h2 class="font-heading text-title-sm text-ink">
      {{ dayTitle(date) }} 마감 공고 {{ items.length }}건
    </h2>
    <p v-if="items.length === 0" class="text-sm text-ink-muted">이 날 마감하는 공고가 없어요.</p>
    <ul v-else class="flex flex-col gap-3">
      <li v-for="p in items" :key="p.id" class="flex flex-col">
        <span class="text-xs text-ink-muted">{{ p.company }}</span>
        <span class="flex items-baseline gap-2">
          <RouterLink
            class="min-w-0 font-heading text-md break-words text-ink no-underline hover:underline"
            :to="{ name: routeName, params: { id: p.id } }"
          >
            {{ p.title }}
          </RouterLink>
          <span class="shrink-0 text-xs font-bold text-danger-700">{{
            deadlineText(p.expiresAt)
          }}</span>
        </span>
      </li>
    </ul>
    <BaseButton variant="secondary" size="sm" class="self-start" @click="$emit('show-list')">
      마감 공고 모두 보기
    </BaseButton>
  </BaseCard>
</template>
