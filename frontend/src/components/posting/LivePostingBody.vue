<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import { liveFacts, liveTextSections } from '@/features/posting/liveDetail'
import type { LivePostingDetail } from '@/types/posting'

// 실시간 공공기관 공고 상세의 본문(왼쪽 긴 글 + 오른쪽 360 정보). 좁은 화면은 정보 칸이 먼저 온다.
// 긴 글은 외부에서 받은 것이라 글자로만 보여 주고 줄바꿈은 살린다.
interface Props {
  posting: LivePostingDetail
}

const { posting } = defineProps<Props>()

const sections = computed(() => liveTextSections(posting))
const facts = computed(() => liveFacts(posting))
</script>

<template>
  <div class="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-8 xl:gap-12">
    <BaseCard
      as="aside"
      padding="md"
      class="lg:order-last lg:w-90 lg:shrink-0"
      aria-label="채용 정보"
    >
      <h2 class="font-heading text-title-sm text-ink">채용 정보</h2>
      <dl class="flex flex-col gap-2.5">
        <div v-for="fact in facts" :key="fact.label" class="flex gap-3 text-sm">
          <dt class="w-18 shrink-0 font-semibold text-ink-soft">{{ fact.label }}</dt>
          <dd class="min-w-0 wrap-anywhere text-text">{{ fact.value }}</dd>
        </div>
      </dl>
    </BaseCard>
    <div class="flex min-w-0 flex-1 flex-col gap-4">
      <BaseCard v-for="section in sections" :key="section.title" :title="section.title">
        <p class="text-sm wrap-anywhere whitespace-pre-wrap text-text">{{ section.text }}</p>
      </BaseCard>
      <BaseEmpty
        v-if="!sections.length"
        message="등록된 상세 내용이 없어요. 원문 보기에서 확인해 주세요."
      />
    </div>
  </div>
</template>
