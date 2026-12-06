<script setup lang="ts">
import { boardLabel } from '@/api/posts'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import type { ProfileActivity } from '@/types/user'

// 공개 활동(Figma S-04): 글 한 줄 = 게시판 칩 + 제목 + 오른쪽 "12/11 · 댓글 4". 게시판·날짜·댓글 수는 서버에 아직 없어 있을 때만 보인다.
interface Props {
  activities: ProfileActivity[]
}

defineProps<Props>()

function dateText(value: string | undefined): string {
  return value ? `${Number(value.slice(5, 7))}/${Number(value.slice(8, 10))}` : ''
}
</script>

<template>
  <BaseCard radius="lg" gap="md" title="공개 활동" class="min-w-0 flex-1">
    <p v-if="!activities.length" class="text-sm text-ink-muted">공개 활동이 없어요.</p>
    <ul v-else class="flex flex-col">
      <li
        v-for="post in activities"
        :key="post.id"
        class="flex items-center gap-3 border-t border-line-soft py-3.5 first:border-t-0 first:pt-0"
      >
        <BaseChip v-if="post.category && boardLabel(post.category)" shape="pill">
          {{ boardLabel(post.category) }}
        </BaseChip>
        <RouterLink
          class="min-w-0 flex-1 truncate text-body-md font-bold text-ink no-underline hover:underline"
          :to="`/community/${post.id}`"
        >
          {{ post.title }}
        </RouterLink>
        <span v-if="post.createdAt" class="shrink-0 text-xs text-ink-muted">
          {{ dateText(post.createdAt)
          }}{{ post.commentCount !== undefined ? ` · 댓글 ${post.commentCount}` : '' }}
        </span>
      </li>
    </ul>
  </BaseCard>
</template>
