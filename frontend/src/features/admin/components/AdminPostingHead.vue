<script setup lang="ts">
import { POSTING_COLUMN } from '../adminPostingColumns'

// A-01 표의 머리 줄(제목·회사·직무·마감·용도·추출 상태). 좁은 화면에서는 줄이 쌓이므로 숨긴다.
</script>

<template>
  <div
    class="hidden items-center gap-3 border-b border-line-card bg-surface-soft px-5 py-3.5 text-xs font-semibold text-ink-soft lg:flex"
    aria-hidden="true"
  >
    <span class="min-w-0 flex-1">제목</span>
    <span :class="POSTING_COLUMN.company">회사</span>
    <span :class="POSTING_COLUMN.job">직무</span>
    <span :class="POSTING_COLUMN.due">마감</span>
    <span :class="POSTING_COLUMN.split">용도</span>
    <span :class="POSTING_COLUMN.status">추출 상태</span>
    <span :class="POSTING_COLUMN.actions"></span>
  </div>
</template>
