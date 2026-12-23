<script setup lang="ts">
import { boardLabel } from '@/api/posts'
import BaseCard from '@/components/common/BaseCard.vue'
import type { ProfileActivity } from '@/types/user'

// 공개 활동(12/23): 커뮤니티 공개 글을 한 줄씩. 제목 아래 작은 글로 게시판과 작성일. 경험 기록은 공개하지 않는다.
interface Props {
  activities: ProfileActivity[]
}

defineProps<Props>()

function meta(post: ProfileActivity): string {
  const date = post.createdAt?.slice(0, 10).replaceAll('-', '.')
  return [post.boardType && boardLabel(post.boardType), date].filter(Boolean).join(' · ')
}
</script>

<template>
  <BaseCard radius="lg" gap="tight" title="공개 활동" class="min-w-0 flex-1">
    <p v-if="!activities.length" class="text-sm text-ink-muted">공개 활동이 없어요.</p>
    <ul v-else class="divide-y divide-line-soft">
      <li v-for="post in activities" :key="post.id">
        <RouterLink
          class="group flex flex-col gap-0.5 py-3 no-underline"
          :to="`/community/${post.id}`"
        >
          <span class="truncate text-body-md text-ink group-hover:text-primary-600">{{
            post.title
          }}</span>
          <span v-if="meta(post)" class="text-xs text-ink-muted">{{ meta(post) }}</span>
        </RouterLink>
      </li>
    </ul>
  </BaseCard>
</template>
