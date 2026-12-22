<script setup lang="ts">
import { computed } from 'vue'
import { NO_ROLE_LABEL } from '@/api/posts'
import { useRoutePrefetch } from '@/composables/useRoutePrefetch'
import { monthDayOf } from '@/utils/shortDate'
import BaseIcon from '@/components/common/BaseIcon.vue'
import PostAuthor from '@/components/community/PostAuthor.vue'
import type { PostItem } from '@/types/community'
import { cn } from '@/utils/cn'
import { POST_COLUMN } from '../postListColumns'

// S-23 목록의 글 한 줄: 제목(굵게) · 작성자 · 직무 · 댓글 수 · 조회 수 · 좋아요 수 · 날짜(12/11). 표가 좁으면 제목 아래에 한 줄로 쌓는다.
// 운영자가 상단에 고정한 글(12/21)은 제목 앞에 압정 아이콘을 달고 줄 바탕을 옅게 칠한다(서버가 목록 맨 위로 보낸다).
interface Props {
  post: PostItem
}

const { post } = defineProps<Props>()

// 마우스를 올리거나 초점이 들어오면 글 상세 화면 코드를 미리 받아 둔다
const { prefetch } = useRoutePrefetch()
const detailTo = computed(() => ({ name: 'PostDetail', params: { id: post.id } }))
</script>

<template>
  <div
    :class="
      cn(
        'flex min-w-0 flex-col gap-1 px-5 py-3.5 text-label text-ink @2xl:flex-row @2xl:items-center @2xl:gap-0',
        post.pinned && 'bg-primary-50',
      )
    "
    @mouseenter="prefetch(detailTo)"
    @focusin="prefetch(detailTo)"
  >
    <div class="flex min-w-0 flex-1 items-center gap-2">
      <span v-if="post.pinned" class="inline-flex shrink-0 text-ink" title="고정">
        <BaseIcon name="pin" label="고정" class="size-4" />
      </span>
      <RouterLink
        class="min-w-0 flex-1 truncate text-body-md font-bold text-ink no-underline hover:underline"
        :to="{ name: 'PostDetail', params: { id: post.id } }"
      >
        {{ post.title }}
      </RouterLink>
    </div>
    <div class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 @2xl:contents">
      <PostAuthor :author="post.author" :class="['min-w-0', POST_COLUMN.author]" />
      <span :class="POST_COLUMN.job">{{ post.jobRoleName || NO_ROLE_LABEL }}</span>
      <span :class="POST_COLUMN.comment" :aria-label="`댓글 ${post.commentCount}개`">
        <span class="@2xl:hidden">댓글 </span>{{ post.commentCount }}
      </span>
      <span :class="POST_COLUMN.view" :aria-label="`조회 ${post.viewCount}회`">
        <span class="@2xl:hidden">조회 </span>{{ post.viewCount }}
      </span>
      <span :class="POST_COLUMN.like" :aria-label="`좋아요 ${post.likeCount}개`">
        <span class="@2xl:hidden">좋아요 </span>{{ post.likeCount }}
      </span>
      <time :class="POST_COLUMN.date" :datetime="post.createdAt ?? undefined">{{
        monthDayOf(post.createdAt)
      }}</time>
    </div>
  </div>
</template>
