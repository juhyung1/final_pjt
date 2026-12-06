<script setup lang="ts">
import { useRoute } from 'vue-router'
import { COMMENT_MAX } from '@/api/posts'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useAuthStore } from '@/stores/auth'
import { computed } from 'vue'
import { useComments } from '../composables/useComments'
import PostCommentItem from './PostCommentItem.vue'

// S-24 댓글 영역: 목록(더 보기)·쓰기(회원)·고치기·지우기. 상태는 useComments 가 맡는다.
interface Props {
  postId: string
}

const { postId } = defineProps<Props>()
const route = useRoute()
const auth = useAuthStore()
const c = useComments(() => postId)
const { newComment, editBody, removeOpen } = c
const loginLink = computed(() => ({ path: '/login', query: { redirect: route.fullPath } }))
</script>

<template>
  <section class="flex flex-col gap-3" aria-labelledby="comments-title">
    <h2 id="comments-title" class="font-heading text-md font-bold text-ink">
      댓글 {{ c.commentTotal.value }}
    </h2>

    <LoadError
      v-if="c.commentsError.value"
      :message="c.commentsError.value.message"
      :request-id="c.commentsError.value.requestId"
    >
      <BaseButton variant="secondary" size="sm" @click="c.loadComments(true)">다시 시도</BaseButton>
    </LoadError>

    <p v-else-if="!c.commentsLoading.value && c.comments.value.length === 0" class="text-ink-muted">
      첫 댓글을 남겨 보세요.
    </p>

    <ul v-if="c.comments.value.length">
      <li v-for="comment in c.comments.value" :key="comment.id">
        <PostCommentItem
          v-model:edit-body="editBody"
          :comment="comment"
          :is-editing="c.editingId.value === comment.id"
          :is-saving="c.editSaving.value"
          :error="c.editError.value"
          @edit="c.startEdit"
          @save="c.saveEdit"
          @cancel="c.editingId.value = null"
          @remove="c.askRemove"
        />
      </li>
    </ul>

    <div v-if="c.commentsLoading.value" class="flex justify-center p-6"><BaseSpinner /></div>
    <BaseButton
      v-else-if="c.hasMoreComments.value && !c.commentsError.value"
      variant="secondary"
      size="sm"
      @click="c.loadComments()"
    >
      댓글 더 보기
    </BaseButton>

    <form
      v-if="auth.isLoggedIn"
      class="flex flex-col items-end gap-2"
      @submit.prevent="c.onAddComment"
    >
      <div class="w-full">
        <BaseTextarea
          v-model="newComment"
          label="댓글 쓰기"
          rows="3"
          :maxlength="COMMENT_MAX"
          :hint="`${newComment.length} / ${COMMENT_MAX}`"
          :error="c.commentError.value"
        />
      </div>
      <BaseButton type="submit" :loading="c.commentSaving.value">댓글 등록</BaseButton>
    </form>
    <p v-else class="text-ink-muted">
      <RouterLink class="text-primary-600" :to="loginLink">로그인</RouterLink>하면 댓글을 쓸 수
      있어요.
    </p>

    <BaseConfirm
      v-model="removeOpen"
      title="댓글을 지울까요?"
      message="지운 댓글은 되돌릴 수 없어요."
      confirm-label="삭제"
      danger
      :loading="c.removing.value"
      :error="c.removeError.value"
      @confirm="c.onRemoveComment"
    />
  </section>
</template>
