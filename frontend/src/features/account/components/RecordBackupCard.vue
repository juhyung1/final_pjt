<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import { seoulToday } from '@/api/challengeStreak'
import { useRecordBackup } from '../composables/useRecordBackup'

// 마이페이지 "기록 백업"(12/22 홈에서 옮김): 내 경험 기록과 실험을 파일 하나(CSV)로 내려받는다.
const { saving, done, error, download } = useRecordBackup(seoulToday())
</script>

<template>
  <section class="flex min-w-0 flex-col gap-4" aria-label="기록 백업">
    <p class="text-label text-ink-soft">경험 기록과 실험을 CSV 파일로 내려받아 보관해요.</p>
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
  </section>
</template>
