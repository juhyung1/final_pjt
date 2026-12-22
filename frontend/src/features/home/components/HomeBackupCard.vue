<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { useHomeBackup } from '../composables/useHomeBackup'

// 홈 "백업 카드"(디자인 목업 v2): 내 경험 기록과 실험을 파일 하나(CSV)로 내려받는다.
interface Props {
  today: string
}

const { today } = defineProps<Props>()
const { saving, done, error, download } = useHomeBackup(today)
</script>

<template>
  <BaseCard radius="lg" gap="md" class="min-w-0">
    <template #header>
      <div class="flex items-end justify-between gap-3 border-b border-line pb-3">
        <h2 class="font-heading text-title-sm text-ink">백업 카드</h2>
        <span class="text-xs text-ink-soft">데이터 보관</span>
      </div>
    </template>
    <p class="text-label text-ink-soft">경험 기록과 실험을 내려받아 보관해요.</p>
    <div>
      <BaseButton
        variant="secondary"
        size="sm"
        :loading="saving"
        loading-text="준비 중…"
        :success="done"
        success-text="내려받았어요"
        @click="download"
      >
        내려받기
      </BaseButton>
    </div>
    <p v-if="error" class="text-xs text-danger-ink" role="alert">{{ error }}</p>
  </BaseCard>
</template>
