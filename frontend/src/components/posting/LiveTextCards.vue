<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import BaseClampText from '@/components/common/BaseClampText.vue'
import type { LiveTextSection } from '@/features/posting/liveDetail'

// 실시간 공공기관 공고 상세의 원문 카드 묶음. 등록 공고의 "주요 업무" 카드처럼 6줄까지 보이고 더보기/접기 한다.
// 긴 글은 외부에서 받은 것이라 글자로만 보여 주고 줄바꿈은 살린다.
interface Props {
  sections: LiveTextSection[]
}

defineProps<Props>()
</script>

<template>
  <BaseCard v-for="section in sections" :key="section.title" :title="section.title">
    <BaseClampText class="text-sm leading-relaxed wrap-anywhere text-text" :text="section.text">
      <p class="whitespace-pre-wrap">{{ section.text }}</p>
    </BaseClampText>
  </BaseCard>
</template>
