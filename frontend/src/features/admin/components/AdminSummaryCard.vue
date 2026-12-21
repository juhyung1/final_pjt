<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import { SUMMARY_LIMIT_OPTIONS, useAdminSummary } from '../composables/useAdminSummary'

// 공고 요약 만들기(운영자): 본문은 있고 AI 요약이 없는 공고를 최신순으로 골라 3줄 요약을 만든다. 회원 AI 한도를 쓰지 않는다.
const s = useAdminSummary()
</script>

<template>
  <div class="flex flex-wrap items-center gap-3 rounded-lg border border-line-card bg-surface px-5 py-4">
    <div class="min-w-0 flex-1">
      <p class="text-sm font-bold text-ink">공고 요약 만들기</p>
      <p class="text-xs text-ink-muted">
        요약이 없는 공고를 최신순으로 골라 AI 3줄 요약을 만들어요. 회원의 AI 한도는 쓰지 않아요.
      </p>
      <p v-if="s.message.value" class="mt-1 text-sm text-ink" role="status">{{ s.message.value }}</p>
      <p v-if="s.error.value" class="mt-1 text-sm text-danger-600" role="alert">
        {{ s.error.value.message }}
      </p>
    </div>
    <label class="flex items-center gap-2 text-sm text-ink-soft">
      한 번에
      <select
        v-model.number="s.limit.value"
        class="rounded-md border border-line-card bg-surface px-2 py-1.5 text-sm"
        :disabled="s.running.value"
      >
        <option v-for="n in SUMMARY_LIMIT_OPTIONS" :key="n" :value="n">{{ n }}건</option>
      </select>
    </label>
    <BaseButton variant="secondary" :loading="s.running.value" loading-text="만드는 중…" @click="s.run">
      공고 요약 만들기
    </BaseButton>
  </div>
</template>
