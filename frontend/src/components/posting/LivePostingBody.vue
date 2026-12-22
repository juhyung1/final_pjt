<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { liveInfoFacts, liveProcessSections } from '@/features/posting/liveDetail'
import type { LivePostingDetail } from '@/types/posting'
import LiveTextCards from './LiveTextCards.vue'

// 실시간 공공기관 공고 상세의 "상세 요강" 탭: 채용 정보와 전형 절차. 지원 자격 같은 요건은 "지원 요건" 탭에 있다.
interface Props {
  posting: LivePostingDetail
}

const { posting } = defineProps<Props>()

const facts = computed(() => liveInfoFacts(posting))
const sections = computed(() => liveProcessSections(posting))
</script>

<template>
  <div class="flex flex-col gap-4">
    <BaseCard title="채용 정보">
      <dl class="flex flex-col gap-2.5">
        <div v-for="fact in facts" :key="fact.label" class="flex gap-3 text-sm">
          <dt class="w-18 shrink-0 font-semibold text-ink-soft">{{ fact.label }}</dt>
          <dd class="min-w-0 wrap-anywhere text-text">{{ fact.value }}</dd>
        </div>
      </dl>
    </BaseCard>
    <LiveTextCards :sections="sections" />
  </div>
</template>
