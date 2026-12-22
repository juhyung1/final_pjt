<script setup lang="ts">
import type { PostItem } from '@/types/community'
import { cn } from '@/utils/cn'
import PostListHead from './PostListHead.vue'
import PostListItem from './PostListItem.vue'

// 게시글 목록 표(머리 줄 + 글 줄). 게시판 목록과 내 활동 화면(12/21 QA)이 같이 쓴다.
// 같은 조건을 다시 불러오는 동안(busy)은 흐리게 보인다.
interface Props {
  items: PostItem[]
  busy?: boolean
}

const { items, busy = false } = defineProps<Props>()
</script>

<template>
  <div
    :class="
      cn(
        '@container overflow-hidden rounded-lg border border-line-card bg-surface transition-opacity duration-fast ease-out-soft',
        busy && 'opacity-60',
      )
    "
    :aria-busy="busy"
  >
    <PostListHead />
    <ul class="flex flex-col divide-y divide-line-card">
      <li v-for="post in items" :key="post.id" class="min-w-0">
        <PostListItem :post="post" />
      </li>
    </ul>
  </div>
</template>
