<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import type { AnalysisStatus } from '@/types/analysis'

// 직무 희망 카드(S-28)를 만들 수 없을 때: 분석 없음(null) · 오래됨 · 근거 삭제 · 고를 수 있는 직무 없음(CURRENT).
interface Props {
  status: AnalysisStatus | null
}

const { status } = defineProps<Props>()

const GUIDES: Record<AnalysisStatus | 'NONE', { message: string; link: string }> = {
  NONE: {
    message: '분석을 먼저 해 보세요. 분석한 점수로 카드를 만들어 드려요.',
    link: '직무 분석으로 가기',
  },
  INVALIDATED: {
    message: '근거로 쓴 기록이 지워져서 이 분석으로는 카드를 만들 수 없어요. 다시 분석해 주세요.',
    link: '직무 분석에서 다시 분석하기',
  },
  STALE: {
    message: '기록이 바뀌었어요. 다시 분석해 주세요.',
    link: '직무 분석에서 다시 분석하기',
  },
  CURRENT: {
    message:
      '카드에 쓸 점수가 아직 없어요. 해 본 정도는 경험이 2건 이상, 다시 하고 싶은 정도는 체크아웃이 2일 이상 쌓이면 보여 드려요.',
    link: '직무 분석 보기',
  },
}
const guide = computed(() => GUIDES[status ?? 'NONE'])
</script>

<template>
  <BaseCard>
    <BaseEmpty :message="guide.message">
      <RouterLink class="text-sm font-semibold text-primary-600" :to="{ name: 'Analysis' }">
        {{ guide.link }}
      </RouterLink>
    </BaseEmpty>
  </BaseCard>
</template>
