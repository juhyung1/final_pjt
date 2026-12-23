<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import BaseBackLink from '@/components/common/BaseBackLink.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import LoadError from '@/components/record/LoadError.vue'
import PostCommentSection from '@/features/community/components/PostCommentSection.vue'
import PostEngagementBar from '@/features/community/components/PostEngagementBar.vue'
import PostDetailHeader from '@/features/community/components/PostDetailHeader.vue'
import { usePostDetail } from '@/features/community/composables/usePostDetail'

// S-24 게시글 상세 (공개, 댓글 쓰기는 회원). 글 불러오기·삭제는 usePostDetail, 댓글은 PostCommentSection 이 맡는다.
const router = useRouter()
const detail = usePostDetail()
const { post, error, deleteOpen } = detail

// 머리의 "댓글 N" 은 댓글을 쓰거나 지울 때마다 댓글 영역이 알려 주는 값을 따른다(없으면 글이 가진 값).
const liveCount = ref<number | null>(null)
watch(detail.id, () => (liveCount.value = null))
</script>

<template>
  <div class="flex flex-col gap-6">
    <BaseBackLink :to="{ name: 'CommunityList', query: post ? { board: post.boardType } : {} }">
      커뮤니티
    </BaseBackLink>

    <!-- 글 카드와 댓글 카드 자리. 높이는 본문이 두 줄이고 댓글이 하나인 글에 맞췄다(본문·댓글이 길면 더 커진다). -->
    <BaseSkeletonArea v-if="detail.loading.value" class="flex flex-col gap-6">
      <BaseSkeleton shape="block" size-class="h-85 md:h-66" />
      <BaseSkeleton shape="block" size-class="h-63 md:h-57" />
    </BaseSkeletonArea>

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
      <!-- 글 하나는 카드 한 장이다: 머리(제목·글쓴이·수정·삭제), 본문, 좋아요·스크랩·신고. 댓글은 카드 밖에 둔다. -->
      <BaseCard as="article" gap="md">
        <PostDetailHeader
          :post="post"
          :comment-count="liveCount ?? post.commentCount"
          @edit="router.push({ name: 'PostEdit', params: { id: post.id } })"
          @delete="deleteOpen = true"
        />
        <!-- 줄바꿈을 그대로 보인다. 본문은 글자로만 그리므로(v-html 아님) 스크립트가 실행되지 않는다. -->
        <!-- 문단은 읽기 좋은 폭(base.css)에서 줄이 바뀌므로, 구분선은 카드 폭을 다 쓰는 바깥 상자에 긋는다. -->
        <div class="border-t border-line pt-4">
          <p class="text-body-md text-prose wrap-anywhere whitespace-pre-wrap text-ink">
            {{ post.body }}
          </p>
        </div>
        <PostEngagementBar :post="post" class="border-t border-line pt-4" />
      </BaseCard>

      <PostCommentSection :post-id="detail.id.value" @count="liveCount = $event" />
    </template>

    <BaseConfirm
      v-model="deleteOpen"
      title="글을 지울까요?"
      message="댓글도 함께 지워지고 되돌릴 수 없어요."
      confirm-label="삭제"
      danger
      :loading="detail.deleting.value"
      loading-text="삭제 중"
      :error="detail.deleteError.value"
      @confirm="detail.onDeletePost"
    />
  </div>
</template>
