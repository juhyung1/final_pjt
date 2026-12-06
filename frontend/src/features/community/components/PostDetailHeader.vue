<script setup lang="ts">
import { boardLabel, isEdited } from '@/api/posts'
import { monthDayOf } from '@/utils/shortDate'
import BaseButton from '@/components/common/BaseButton.vue'
import PostAuthor from '@/components/community/PostAuthor.vue'
import type { Post } from '@/types/community'

// S-24 글 머리: 게시판·직무 한 줄, 제목, 작성자·날짜·댓글 수, 그리고 작성자(mine)에게만 보이는 수정·삭제 버튼.
interface Props {
  post: Post
  commentCount: number
}

defineProps<Props>()
defineEmits<{ (e: 'edit'): void; (e: 'delete'): void }>()
</script>

<template>
  <header class="flex flex-col gap-2">
    <p class="text-xs font-semibold text-primary-600">
      {{ boardLabel(post.boardType)
      }}<template v-if="post.jobRoleName"> · {{ post.jobRoleName }}</template>
    </p>
    <h1 class="font-heading text-display wrap-anywhere text-ink">{{ post.title }}</h1>
    <div class="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-label text-text-muted">
      <PostAuthor :author="post.author" tone="link" />
      <span aria-hidden="true">·</span>
      <time :datetime="post.createdAt ?? undefined">{{ monthDayOf(post.createdAt) }}</time>
      <span v-if="isEdited(post)">(수정됨)</span>
      <span aria-hidden="true">·</span>
      <span>댓글 {{ commentCount }}</span>
    </div>
    <div v-if="post.mine" class="flex gap-2 pt-1">
      <BaseButton variant="secondary" size="sm" @click="$emit('edit')">수정</BaseButton>
      <BaseButton variant="danger" size="sm" @click="$emit('delete')">삭제</BaseButton>
    </div>
  </header>
</template>
