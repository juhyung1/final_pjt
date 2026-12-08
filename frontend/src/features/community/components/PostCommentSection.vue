<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { COMMENT_MAX } from '@/api/posts'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useAuthStore } from '@/stores/auth'
import { submitOnShortcut } from '@/utils/formShortcut'
import { useComments } from '../composables/useComments'
import PostCommentItem from './PostCommentItem.vue'

// S-24 댓글 카드: 제목+건수 칩, 댓글 목록(더 보기), 입력 줄(회원)·로그인 안내(비회원), 고치기·지우기. 상태는 useComments 가 맡는다.
interface Props {
  postId: string
}

const { postId } = defineProps<Props>()
const emit = defineEmits<{ (e: 'count', total: number): void }>()
const route = useRoute()
const auth = useAuthStore()
const c = useComments(() => postId)
const { newComment, editBody, removeOpen } = c
const loginLink = computed(() => ({ path: '/login', query: { redirect: route.fullPath } }))
watch(c.commentTotal, (total) => emit('count', total))
</script>

<template>
  <BaseCard as="section" gap="md" aria-labelledby="comments-title">
    <template #header>
      <div class="flex items-center gap-2">
        <h2 id="comments-title" class="font-heading text-title-sm text-ink">댓글</h2>
        <BaseChip tone="strong" shape="pill">{{ c.commentTotal.value }}</BaseChip>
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

    <ul v-if="c.comments.value.length" class="flex flex-col gap-3">
      <li v-for="comment in c.comments.value" :key="comment.id">
        <PostCommentItem
          v-model:edit-body="editBody"
          :comment="comment"
          :is-new="c.isNewComment(comment.id)"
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
      class="flex flex-col gap-1"
      novalidate
      @submit.prevent="c.onAddComment"
    >
      <div class="flex items-stretch gap-2.5">
        <div class="min-w-0 flex-1">
          <BaseInput
            v-model="newComment"
            aria-label="댓글 쓰기"
            placeholder="댓글을 남겨 주세요"
            :maxlength="COMMENT_MAX"
            :aria-invalid="c.commentError.value ? 'true' : undefined"
            enterkeyhint="send"
            @keydown="submitOnShortcut"
          />
        </div>
        <BaseButton type="submit" :loading="c.commentSaving.value" loading-text="등록 중…"
          >등록</BaseButton
        >
      </div>
      <p v-if="c.commentError.value" class="text-label text-danger-600" role="alert">
        {{ c.commentError.value }}
      </p>
    </form>
    <p v-else class="text-label text-text-muted">
      로그인하면 댓글을 남길 수 있어요.
      <RouterLink class="font-semibold text-primary-600" :to="loginLink">로그인</RouterLink>
    </p>

    <BaseConfirm
      v-model="removeOpen"
      title="댓글을 지울까요?"
      message="지운 댓글은 되돌릴 수 없어요."
      confirm-label="삭제"
      danger
      :loading="c.removing.value"
      loading-text="삭제 중…"
      :error="c.removeError.value"
      @confirm="c.onRemoveComment"
    />
  </BaseCard>
</template>
