<script setup lang="ts">
import { computed } from 'vue'
import { boardLabel } from '@/api/posts'
import { useRoutePrefetch } from '@/composables/useRoutePrefetch'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseIcon from '@/components/common/BaseIcon.vue'
import BaseRelativeTime from '@/components/common/BaseRelativeTime.vue'
import PostAuthor from '@/components/community/PostAuthor.vue'
import type { PostItem } from '@/types/community'
import { cn } from '@/utils/cn'

// S-23 목록의 글 한 줄(12/23 사용자 결정): 제목과 그 아래 작성자·작성 시간,
// 게시판이 섞이는 목록(내 활동)에서만 왼쪽에 게시판 칩(showBoard). 게시판 목록은 어느 게시판인지 이미 알아 칩이 없다.
// 오른쪽 끝에 조회·좋아요·댓글(아이콘+숫자)과 스크랩. 내가 누른 좋아요는 빨강, 스크랩은 노랑으로 속을 채운다(글 상세와 같은 색).
// 스크랩 수는 목록 API 에 없어 아이콘만 둔다. 표가 좁으면 반응 줄이 작성자 아래로 내려간다.
// 운영자가 상단에 고정한 글(12/21)은 줄 맨 왼쪽에 압정 아이콘을 달고 줄 바탕을 옅게 칠한다(서버가 목록 맨 위로 보낸다).
interface Props {
  post: PostItem
  /** 게시판 칩을 보인다(여러 게시판의 글이 섞이는 목록) */
  showBoard?: boolean
}

const { post, showBoard = false } = defineProps<Props>()

// 마우스를 올리거나 초점이 들어오면 글 상세 화면 코드를 미리 받아 둔다
const { prefetch } = useRoutePrefetch()
const detailTo = computed(() => ({ name: 'PostDetail', params: { id: post.id } }))
const board = computed(() => (showBoard ? boardLabel(post.boardType) : ''))

const STAT = 'inline-flex items-center gap-1 @lg:min-w-11'
</script>

<template>
  <div
    :class="
      cn(
        'flex min-w-0 items-start gap-3.5 px-5 py-3.5 text-label text-ink-soft @lg:items-center max-md:px-4',
        post.pinned && 'bg-primary-100/60',
      )
    "
    @mouseenter="prefetch(detailTo)"
    @focusin="prefetch(detailTo)"
  >
    <span v-if="post.pinned" class="inline-flex shrink-0 text-ink @max-lg:mt-1" title="고정">
      <BaseIcon name="pin" label="고정" class="size-4" />
    </span>
    <BaseChip v-if="board" class="shrink-0" tone="neutral">{{ board }}</BaseChip>
    <div class="flex min-w-0 flex-1 flex-col gap-2 @lg:flex-row @lg:items-center @lg:gap-4">
      <div class="flex min-w-0 flex-1 flex-col gap-1">
        <RouterLink
          class="truncate text-body-md font-semibold text-ink no-underline hover:underline"
          :to="detailTo"
        >
          {{ post.title }}
        </RouterLink>
        <div class="flex min-w-0 items-center gap-1.5 text-xs">
          <PostAuthor :author="post.author" />
          <template v-if="post.createdAt">
            <span aria-hidden="true">·</span>
            <BaseRelativeTime class="shrink-0" :value="post.createdAt" />
          </template>
        </div>
      </div>
      <div class="flex shrink-0 items-center gap-3 text-xs tabular-nums @lg:gap-2">
        <span :class="STAT" role="img" :aria-label="`조회 ${post.viewCount}회`">
          <BaseIcon name="views" class="size-4" />{{ post.viewCount }}
        </span>
        <span
          :class="cn(STAT, post.likedByMe && 'text-heart')"
          role="img"
          :aria-label="`좋아요 ${post.likeCount}개${post.likedByMe ? ', 내가 누름' : ''}`"
        >
          <BaseIcon :name="post.likedByMe ? 'heart-fill' : 'heart'" class="size-4" />{{
            post.likeCount
          }}
        </span>
        <span :class="STAT" role="img" :aria-label="`댓글 ${post.commentCount}개`">
          <BaseIcon name="comment" class="size-4" />{{ post.commentCount }}
        </span>
        <BaseIcon
          :name="post.scrappedByMe ? 'star' : 'star-outline'"
          :label="post.scrappedByMe ? '스크랩한 글' : '스크랩 안 함'"
          :class="cn('size-4', post.scrappedByMe && 'text-scrap-fill')"
        />
      </div>
    </div>
  </div>
</template>
