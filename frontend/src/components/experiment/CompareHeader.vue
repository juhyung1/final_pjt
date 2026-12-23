<script setup lang="ts">
import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'

// S-16 제목 줄(12/23 디자인 v2): 실험 이름, 그 아래 작은 글 한 줄 "직무 · 전 기간 · 후 기간", 오른쪽에 작은 버튼 두 개.
interface Props {
  title: string
  jobRoleName?: string
  before?: string
  after?: string
  proposalLink: RouteLocationRaw
}

const { jobRoleName = '', before = '', after = '' } = defineProps<Props>()

const basis = computed(() =>
  [jobRoleName, before && `전 ${before}`, after && `후 ${after}`].filter(Boolean).join(' · '),
)
</script>

<template>
  <header class="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
    <div class="flex min-w-0 flex-1 basis-70 flex-col gap-1">
      <h1 tabindex="-1" class="font-heading text-xl wrap-anywhere text-ink">{{ title }}</h1>
      <p v-if="basis" class="text-label text-ink-soft tabular-nums">{{ basis }}</p>
    </div>
    <div class="flex flex-wrap gap-2">
      <BaseButton variant="secondary" size="sm" :to="{ name: 'Analysis' }">분석 보기</BaseButton>
      <BaseButton size="sm" :to="proposalLink">실험 제안으로</BaseButton>
    </div>
  </header>
</template>
