<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import AnalysisStatusNotices from './AnalysisStatusNotices.vue'

// S-10 분석 없음 상태(Figma 상태 메모): 기록이 없으면 "첫 경험 기록하기"(→ S-07), 있으면 "분석하기".
interface Props {
  hasRecords: boolean | null
  running: boolean
  runError: { message: string; requestId?: string | null } | null
}

defineProps<Props>()
defineEmits<{ (e: 'run'): void }>()

const router = useRouter()
</script>

<template>
  <BaseCard>
    <BaseEmpty
      :message="
        hasRecords === false
          ? '아직 경험 기록이 없어요. 기록을 쌓으면 직무별로 분석해 드려요.'
          : '기록을 쌓고 분석해 보세요.'
      "
    >
      <BaseButton
        v-if="hasRecords === false"
        variant="create"
        @click="router.push({ name: 'ExperienceNew' })"
      >
        첫 경험 기록하기
      </BaseButton>
      <BaseButton v-else :loading="running" loading-text="분석 중…" @click="$emit('run')"
        >분석하기</BaseButton
      >
    </BaseEmpty>
    <AnalysisStatusNotices :running="running" :run-error="runError" />
  </BaseCard>
</template>
