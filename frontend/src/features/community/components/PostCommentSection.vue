<script setup lang="ts">
import { computed, provide, watch } from 'vue'
import { useRoute } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useAuthStore } from '@/stores/auth'
import { COMMENTS_KEY } from '../composables/commentsContext'
import { useCommentReport } from '../composables/useCommentReport'
import { useComments } from '../composables/useComments'
import PostCommentForm from './PostCommentForm.vue'
import PostCommentThread from './PostCommentThread.vue'
import PostReportModal from './PostReportModal.vue'

// S-24 댓글 카드: 제목+건수 칩, 원댓글과 답글 묶음(더 보기), 입력 줄(회원)·로그인 안내(비회원), 고치기·지우기·신고.
// 목록·쓰기·답글 상태는 useComments, 신고는 useCommentReport 가 맡고, 묶음에는 provide 로 내려 준다.
// 건수는 "삭제된 댓글" 자리를 뺀 수다(글 목록의 댓글 수와 같은 기준).
interface Props {
  postId: string
}

const { postId } = defineProps<Props>()
const emit = defineEmits<{ (e: 'count', total: number): void }>()
const route = useRoute()
const auth = useAuthStore()
const c = useComments(() => postId)
const report = useCommentReport()
const isLoggedIn = computed(() => auth.isLoggedIn)
provide(COMMENTS_KEY, { comments: c, report, isLoggedIn })
const { newComment, removeOpen } = c
const reportOpen = report.open
const loginLink = computed(() => ({ path: '/login', query: { redirect: route.fullPath } }))
watch(c.shownTotal, (total) => emit('count', total))
</script>

<template>
  <BaseCard as="section" gap="md" aria-labelledby="comments-title">
    <template #header>
      <div class="flex items-center gap-2">
        <h2 id="comments-title" class="font-heading text-title-sm text-ink">댓글</h2>
        <BaseChip tone="strong" shape="pill">{{ c.shownTotal.value }}</BaseChip>
      </div>
    </template>

    <LoadError
      v-if="c.commentsError.value"
      :message="c.commentsError.value.message"
      :request-id="c.commentsError.value.requestId"
    >
      <BaseButton variant="secondary" size="sm" @click="c.loadComments(true)">다시 시도</BaseButton>
    </LoadError>

    <p
      v-else-if="!c.commentsLoading.value && c.comments.value.length === 0"
      class="text-sm text-text-muted"
    >
      첫 댓글을 남겨 보세요.
    </p>

    <ul v-if="c.threads.value.length" class="flex flex-col gap-3">
      <li v-for="thread in c.threads.value" :key="thread.root.id">
        <PostCommentThread :thread="thread" />
      </li>
    </ul>

    <BaseSkeletonList v-if="c.commentsLoading.value" :count="1" item-class="h-18" />
    <BaseButton
      v-else-if="c.hasMoreComments.value && !c.commentsError.value"
      variant="secondary"
      size="sm"
      @click="c.loadComments()"
    >
      댓글 더 보기
    </BaseButton>

    <PostCommentForm
      v-if="auth.isLoggedIn"
      v-model="newComment"
      label="댓글 쓰기"
      placeholder="댓글을 남겨 주세요"
      :saving="c.commentSaving.value"
      :error="c.commentError.value"
      @submit="c.onAddComment"
    />
    <p v-else class="text-label text-text-muted">
      로그인하면 댓글을 남길 수 있어요.
      <RouterLink class="font-semibold text-primary-600" :to="loginLink">로그인</RouterLink>
    </p>

    <BaseConfirm
      v-model="removeOpen"
      title="댓글을 지울까요?"
      message="지운 댓글은 되돌릴 수 없어요. 답글이 달린 댓글은 '삭제된 댓글입니다'로 남아요."
      confirm-label="삭제"
      danger
      :loading="c.removing.value"
      loading-text="삭제 중…"
      :error="c.removeError.value"
      @confirm="c.onRemoveComment"
    />
    <PostReportModal
      v-model="reportOpen"
      target="comment"
      :loading="report.reporting.value"
      :error="report.error.value"
      @submit="report.submit"
    />
  </BaseCard>
</template>
