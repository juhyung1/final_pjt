<script setup lang="ts">
import { formatDateTime } from '@/api/posts'
import PostAuthor from '@/components/community/PostAuthor.vue'
import type { PostItem } from '@/types/community'

// S-23 목록의 글 한 줄: 제목(댓글 수)과 작성자·직무·시각.
interface Props {
  post: PostItem
}

defineProps<Props>()
</script>

<template>
  <div class="flex min-w-0 flex-col gap-1 px-4 py-3">
    <RouterLink
      class="truncate font-medium text-ink no-underline hover:underline"
      :to="{ name: 'PostDetail', params: { id: post.id } }"
    >
      {{ post.title }}
      <span
        v-if="post.commentCount"
        class="text-body-sm text-primary"
        :aria-label="`댓글 ${post.commentCount}개`"
      >
        [{{ post.commentCount }}]
      </span>
    </RouterLink>
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-body-sm text-ink-muted">
      <PostAuthor :author="post.author" />
      <span v-if="post.jobRoleName">{{ post.jobRoleName }}</span>
      <time :datetime="post.createdAt ?? undefined">{{ formatDateTime(post.createdAt) }}</time>
    </div>
  </div>
</template>
