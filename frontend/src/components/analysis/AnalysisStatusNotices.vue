<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import AnalysisNotice from './AnalysisNotice.vue'
import { periodNote } from '@/utils/analysisRerun'
import type { AnalysisPeriod } from '@/types/analysis'

// S-10 위쪽 안내 띠 묶음: 다시 분석 필요(STALE·INVALIDATED) 안내와 분석 실행 실패 안내.
// period 가 있으면 "다시 분석"이 쓸 기간을 안내 아래에 한 줄로 보여 준다.
interface Props {
  status?: string
  running: boolean
  period?: AnalysisPeriod
  runError: { message: string; requestId?: string | null } | null
}

defineProps<Props>()
defineEmits<{ (e: 'rerun'): void }>()
</script>

<template>
  <AnalysisNotice v-if="status === 'STALE'" tone="warning" chip="다시 분석 필요" role="status">
    새 기록이 있어요. 경험이나 체크아웃이 바뀌어서 지금 분석에는 아직 반영되지 않았어요.
    <span v-if="period" class="block text-xs">{{ periodNote(period) }}</span>
    <template #action>
      <BaseButton :loading="running" loading-text="분석 중…" @click="$emit('rerun')"
        >다시 분석하기</BaseButton
      >
    </template>
  </AnalysisNotice>
  <AnalysisNotice
    v-else-if="status === 'INVALIDATED'"
    tone="danger"
    chip="다시 분석 필요"
    role="status"
  >
    근거로 쓴 기록이 지워져서 이 분석은 믿기 어려워요. 다시 분석해 주세요.
    <span v-if="period" class="block text-xs">{{ periodNote(period) }}</span>
    <template #action>
      <BaseButton :loading="running" loading-text="분석 중…" @click="$emit('rerun')"
        >다시 분석</BaseButton
      >
    </template>
  </AnalysisNotice>
  <AnalysisNotice v-if="runError" tone="danger" role="alert">
    {{ runError.message }}
    <span v-if="runError.requestId" class="block text-xs">문의 번호 {{ runError.requestId }}</span>
  </AnalysisNotice>
</template>
