<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import AnalysisNotice from './AnalysisNotice.vue'

// S-10 위쪽 안내 띠 묶음: 다시 분석 필요(STALE·INVALIDATED) 안내와 분석 실행 실패 안내.
interface Props {
  status?: string
  running: boolean
  runError: { message: string; requestId?: string | null } | null
}

defineProps<Props>()
defineEmits<{ (e: 'rerun'): void }>()
</script>

<template>
  <AnalysisNotice v-if="status === 'STALE'" tone="warning" chip="다시 분석 필요" role="status">
    기록이 바뀌어서 다시 분석해야 해요.
    <template #action>
      <BaseButton :loading="running" loading-text="분석 중…" @click="$emit('rerun')"
        >다시 분석</BaseButton
      >
    </template>
  </AnalysisNotice>
  <AnalysisNotice v-else-if="status === 'INVALIDATED'" tone="danger" chip="다시 분석 필요" role="status">
    근거로 쓴 기록이 지워져서 이 분석은 믿기 어려워요. 다시 분석해 주세요.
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
