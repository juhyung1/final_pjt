<script setup lang="ts">
import { computed } from 'vue'
import { statusOf } from '@/api/analyses'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseStatus from '@/components/common/BaseStatus.vue'
import { analysisLook } from '@/utils/statusMark'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import type { Analysis } from '@/types/analysis'

// S-10 제목 줄(Figma "분석 상태"): 마지막 분석 기간(#272 문구), 상태 칩, 다시 분석. 진행 기록·직무 희망 카드·공유 관리는 메뉴와 왼쪽 사이드바로 간다(12/22).
interface Props {
  analysis: Analysis | null
  running: boolean
  loading?: boolean // 처음 불러오는 동안: 글 자리는 스켈레톤, 버튼은 잠긴 채로 둔다
}

const { analysis, loading = false } = defineProps<Props>()
defineEmits<{ (e: 'rerun'): void; (e: 'share'): void }>()

const status = computed(() => (analysis ? statusOf(analysis.status) : null))
</script>

<template>
  <BasePageHeader title="내 직무 분석">
    <div class="flex flex-wrap gap-2" :class="analysis || loading ? 'items-center' : 'items-start'">
      <template v-if="loading && !analysis">
        <BaseSkeleton size-class="h-5 w-70" />
        <BaseSkeleton size-class="h-5 w-12" />
      </template>
      <p v-if="analysis" class="text-sm text-text-muted">
        마지막 분석 기간
        <time :datetime="analysis.periodStart">{{ analysis.periodStart }}</time>
        ~
        <time :datetime="analysis.periodEnd">{{ analysis.periodEnd }}</time>
      </p>
      <BaseStatus v-if="status && analysis" v-bind="analysisLook(analysis.status)">{{
        status.label
      }}</BaseStatus>
      <BaseButton
        v-if="analysis || loading"
        variant="secondary"
        size="md"
        :disabled="!analysis"
        @click="$emit('share')"
      >
        멘토에게 공유
      </BaseButton>
      <BaseButton
        v-if="analysis || loading"
        variant="secondary"
        size="md"
        :disabled="!analysis"
        :loading="running"
        loading-text="분석 중"
        @click="$emit('rerun')"
      >
        다시 분석
      </BaseButton>
    </div>
  </BasePageHeader>
</template>
