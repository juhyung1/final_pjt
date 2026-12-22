<script setup lang="ts">
import { POST_COLUMN } from '../postListColumns'

// S-23 표의 머리 줄(제목·작성자·직무·댓글·조회·좋아요·날짜). 표가 좁으면 글 줄이 쌓이므로 머리 줄은 숨긴다.
</script>

<template>
  <div
    class="hidden items-center border-b border-line-card bg-surface-soft px-5 py-3.5 text-xs font-semibold text-ink-soft @2xl:flex"
    aria-hidden="true"
  >
    <span class="min-w-0 flex-1">제목</span>
    <span :class="POST_COLUMN.author">작성자</span>
    <span :class="POST_COLUMN.job">직무</span>
    <span :class="POST_COLUMN.comment">댓글</span>
    <span :class="POST_COLUMN.view">조회</span>
    <span :class="POST_COLUMN.like">좋아요</span>
    <span :class="POST_COLUMN.date">날짜</span>
  </div>
</template>
