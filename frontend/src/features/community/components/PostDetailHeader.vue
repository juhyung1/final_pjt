<script setup lang="ts">
import { isEdited } from '@/api/posts'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseIcon from '@/components/common/BaseIcon.vue'
import BaseRelativeTime from '@/components/common/BaseRelativeTime.vue'
import PostAuthor from '@/components/community/PostAuthor.vue'
import type { Post } from '@/types/community'

// S-24 글 머리: 제목, 작성자·날짜·조회·댓글 수(고정 글이면 맨 앞에 압정 아이콘), 그리고 작성자(mine)에게만 보이는 수정·삭제 버튼.
interface Props {
  post: Post
  commentCount: number
}

defineProps<Props>()
defineEmits<{ (e: 'edit'): void; (e: 'delete'): void }>()
</script>

<template>
  <header class="flex flex-col gap-2">
    <h1 class="font-heading text-title-lg wrap-anywhere text-ink">{{ post.title }}</h1>
    <div class="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-label text-text-muted">
      <span v-if="post.pinned" class="inline-flex text-ink" title="고정">
        <BaseIcon name="pin" label="고정" class="size-4" />
      </span>
      <PostAuthor :author="post.author" tone="link" />
      <span aria-hidden="true">·</span>
      <BaseRelativeTime :value="post.createdAt" />
      <span v-if="isEdited(post)">(수정됨)</span>
      <span aria-hidden="true">·</span>
      <span>조회 {{ post.viewCount }}</span>
      <span aria-hidden="true">·</span>
      <span>댓글 {{ commentCount }}</span>
    </div>
    <div v-if="post.mine" class="flex gap-2 pt-1">
      <BaseButton variant="secondary" size="sm" @click="$emit('edit')">수정</BaseButton>
      <BaseButton variant="danger" size="sm" @click="$emit('delete')">삭제</BaseButton>
    </div>
  </header>
</template>
