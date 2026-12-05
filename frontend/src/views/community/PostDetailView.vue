<script setup lang="ts">
import { useRouter } from 'vue-router'
import { boardLabel, formatDateTime, isEdited } from '@/api/posts'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import PostAuthor from '@/components/community/PostAuthor.vue'
import PostCommentSection from '@/features/community/components/PostCommentSection.vue'
import { usePostDetail } from '@/features/community/composables/usePostDetail'

// S-24 게시글 상세 (공개, 댓글 쓰기는 회원). 글 불러오기·삭제는 usePostDetail, 댓글은 PostCommentSection 이 맡는다.
const router = useRouter()
const detail = usePostDetail()
const { post, error, deleteOpen } = detail
</script>

<template>
  <div class="flex flex-col gap-4">
    <nav aria-label="이동">
      <RouterLink
        class="text-primary"
        :to="{ name: 'CommunityList', query: post ? { board: post.boardType } : {} }"
      >
        ← 목록
      </RouterLink>
    </nav>

    <div v-if="detail.loading.value" class="flex justify-center p-6"><BaseSpinner size="lg" /></div>

    <LoadError
      v-else-if="detail.notFound.value"
      message="글을 찾을 수 없어요. 지워졌거나 볼 수 없는 글이에요."
    >
      <BaseButton variant="secondary" @click="router.push({ name: 'CommunityList' })">
        목록으로
      </BaseButton>
    </LoadError>

    <LoadError v-else-if="error" :message="error.message" :request-id="error.requestId">
      <BaseButton variant="secondary" @click="detail.load">다시 시도</BaseButton>
    </LoadError>

    <template v-else-if="post">
      <article class="flex flex-col gap-4 rounded-card border border-line bg-white px-4 py-5">
        <header class="flex flex-col gap-1 border-b border-line pb-3">
          <p class="text-body-sm text-primary">
            {{ boardLabel(post.boardType)
            }}<template v-if="post.jobRoleName"> · {{ post.jobRoleName }}</template>
          </p>
          <h1 class="wrap-anywhere font-heading text-title-md font-bold text-ink">
            {{ post.title }}
          </h1>
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-body-sm text-ink-muted">
            <PostAuthor :author="post.author" />
            <time :datetime="post.createdAt ?? undefined">{{
              formatDateTime(post.createdAt)
            }}</time>
            <span v-if="isEdited(post)">(수정됨)</span>
          </div>
        </header>

        <!-- 줄바꿈을 그대로 보인다. 본문은 글자로만 그리므로(v-html 아님) 스크립트가 실행되지 않는다. -->
        <p class="wrap-anywhere whitespace-pre-wrap">{{ post.body }}</p>

        <div v-if="post.mine" class="flex justify-end gap-2">
          <BaseButton
            variant="secondary"
            size="sm"
            @click="router.push({ name: 'PostEdit', params: { id: post.id } })"
          >
            수정
          </BaseButton>
          <BaseButton variant="danger" size="sm" @click="deleteOpen = true">삭제</BaseButton>
        </div>
      </article>

      <PostCommentSection :post-id="detail.id.value" />
    </template>

    <BaseConfirm
      v-model="deleteOpen"
      title="글을 지울까요?"
      message="댓글도 함께 지워지고 되돌릴 수 없어요."
      confirm-label="삭제"
      danger
      :loading="detail.deleting.value"
      :error="detail.deleteError.value"
      @confirm="detail.onDeletePost"
    />
  </div>
</template>
