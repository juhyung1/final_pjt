<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import { seoulToday } from '@/api/challengeStreak'
import { useRecordBackup } from '../composables/useRecordBackup'

// 마이페이지 "기록 백업"(12/22 홈에서 옮김): 보여 줄 정리본은 이미 있는 직무 희망 카드 화면에서 인쇄하거나 저장하고(12/23),
// 전체 기록은 여기서 파일 하나(CSV)로 내려받는다.
const { saving, done, error, download } = useRecordBackup(seoulToday())
</script>

<template>
  <section class="flex min-w-0 flex-col gap-6" aria-label="기록 백업">
    <div class="flex flex-col items-start gap-3">
      <h2 class="font-heading text-title-sm text-ink">직무 희망 카드</h2>
      <p class="text-label text-ink-soft">
        분석 결과와 완료한 실험을 카드 한 장으로 인쇄하거나 저장해요.
      </p>
      <BaseButton size="sm" :to="{ name: 'RoleCard' }">카드 인쇄·저장하러 가기</BaseButton>
    </div>
    <div class="flex flex-col items-start gap-3 border-t border-line-soft pt-6">
      <h2 class="font-heading text-title-sm text-ink">전체 기록</h2>
      <p class="text-label text-ink-soft">경험 기록과 실험을 CSV 파일로 내려받아 보관해요.</p>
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
      <p v-if="error" class="text-xs text-danger-ink" role="alert">{{ error }}</p>
    </div>
  </section>
</template>
