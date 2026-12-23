<script setup lang="ts">
import { boardLabel } from '@/api/posts'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import { POPULAR_DAYS } from '../communityActivity'
import { usePopularPosts } from '../composables/usePopularPosts'

// 커뮤니티 사이드바 인기글 Top 3 (12/21 QA): 최근 7일 안에 쓴 글 중 좋아요가 많은 순(서버 GET /posts/popular).
// 순위·제목(글 상세 링크)·게시판·좋아요·댓글 수를 보인다. 좋아요를 받은 글이 없으면 안내 한 줄만 보인다.
const { items, loading, error, load } = usePopularPosts()
</script>

<template>
  <BaseCard radius="lg" padding="md" gap="md" aria-labelledby="popular-posts-title">
    <template #header>
      <div class="flex items-baseline justify-between gap-2">
        <h2 id="popular-posts-title" class="font-heading text-lg text-ink">인기글</h2>
        <p class="text-xs text-ink-muted">최근 {{ POPULAR_DAYS }}일 · 좋아요순</p>
      </div>
    </template>

    <BaseSkeletonList
      v-if="loading && items === null"
      :count="3"
      item-class="h-10"
      gap-class="gap-3"
    />
    <div v-else-if="error" class="flex flex-col items-start gap-2 text-sm text-ink-muted">
      <p>인기글을 불러오지 못했어요.</p>
      <BaseButton variant="secondary" size="sm" @click="load">다시 시도</BaseButton>
    </div>
    <p v-else-if="items !== null && items.length === 0" class="text-sm text-ink-muted">
      최근 {{ POPULAR_DAYS }}일 동안 좋아요를 받은 글이 없어요.
    </p>
    <ol v-else-if="items !== null" class="flex flex-col gap-3">
      <li v-for="(post, index) in items" :key="post.id" class="flex min-w-0 items-start gap-3">
        <span class="w-4 shrink-0 font-heading text-lg text-primary-600" aria-hidden="true">
          {{ index + 1 }}
        </span>
        <div class="flex min-w-0 flex-1 flex-col gap-0.5">
          <RouterLink
            class="truncate text-label font-bold text-ink no-underline hover:underline"
            :to="{ name: 'PostDetail', params: { id: post.id } }"
          >
            {{ post.title }}
          </RouterLink>
          <p class="text-xs text-ink-muted">
            {{ boardLabel(post.boardType) }} · 좋아요 {{ post.likeCount }} · 댓글
            {{ post.commentCount }}
          </p>
        </div>
      </li>
    </ol>
  </BaseCard>
</template>
