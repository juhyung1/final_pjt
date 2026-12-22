<script setup lang="ts">
import { COMMENT_MAX, isEdited } from '@/api/posts'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseRelativeTime from '@/components/common/BaseRelativeTime.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import PostAuthor from '@/components/community/PostAuthor.vue'
import { cn } from '@/utils/cn'
import { submitOnShortcut } from '@/utils/formShortcut'
import type { PostComment } from '@/types/community'

// S-24 댓글 한 건: 연한 파란 바탕 칸에 작성자(멘토 칩)와 본문. 본인 댓글(mine)만 오른쪽 위에 수정·삭제가 보이고,
// 수정 중에는 입력칸으로 바뀐다. 회원에게는 답글(canReply), 남의 댓글에는 신고(canReport)가 붙는다. 신고한 댓글은 "신고됨".
// 답글에 단 답글이면 본문 앞에 "@닉네임"(replyTo)을 붙인다. 답글끼리는 한 묶음에 나란히 보여 누구에게 한 말인지 알 수 없어서다.
// 답글이 남아 자리만 남은 삭제된 원댓글(deleted)은 "삭제된 댓글입니다" 한 줄만 보인다.
interface Props {
  comment: PostComment
  isEditing: boolean
  isSaving: boolean
  error: string
  /** 방금 쓴 댓글이면 바탕이 1초 동안 연한 파랑에서 돌아온다 */
  isNew?: boolean
  canReply?: boolean
  canReport?: boolean
  isReported?: boolean
}

const {
  isNew = false,
  canReply = false,
  canReport = false,
  isReported = false,
} = defineProps<Props>()
const editBody = defineModel<string>('editBody', { default: '' })
defineEmits<{
  (e: 'edit', comment: PostComment): void
  (e: 'save', comment: PostComment): void
  (e: 'cancel'): void
  (e: 'remove', comment: PostComment): void
  (e: 'reply', comment: PostComment): void
  (e: 'report', comment: PostComment): void
}>()
</script>

<template>
  <p v-if="comment.deleted" class="rounded-lg bg-surface-soft px-3.5 py-3 text-sm text-text-muted">
    삭제된 댓글입니다.
  </p>
  <div
    v-else
    :class="
      cn(
        'flex flex-col gap-1.5 rounded-lg bg-surface-soft px-3.5 py-3',
        isNew && 'animate-highlight',
      )
    "
  >
    <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <div class="flex min-w-0 flex-wrap items-center gap-x-2 text-label text-text-muted">
        <PostAuthor class="font-bold" :author="comment.author" />
        <BaseChip v-if="comment.anonymousPostAuthor" tone="primary" shape="pill">글쓴이</BaseChip>
        <BaseRelativeTime :value="comment.createdAt" />
        <span v-if="isEdited(comment)">(수정됨)</span>
      </div>
      <div v-if="!isEditing" class="flex gap-2">
        <BaseTextButton v-if="canReply" size="sm" @click="$emit('reply', comment)">
          답글
        </BaseTextButton>
        <template v-if="comment.mine">
          <BaseTextButton size="sm" @click="$emit('edit', comment)">수정</BaseTextButton>
          <BaseTextButton size="sm" tone="danger" @click="$emit('remove', comment)">
            삭제
          </BaseTextButton>
        </template>
        <span v-else-if="isReported" class="text-xs text-text-muted">신고됨</span>
        <BaseTextButton
          v-else-if="canReport"
          size="sm"
          tone="danger"
          @click="$emit('report', comment)"
        >
          신고
        </BaseTextButton>
      </div>
    </div>

    <form
      v-if="isEditing"
      class="flex flex-col items-end gap-2"
      @submit.prevent="$emit('save', comment)"
    >
      <div class="w-full">
        <BaseTextarea
          v-model="editBody"
          aria-label="댓글 수정"
          rows="3"
          :maxlength="COMMENT_MAX"
          :counter="COMMENT_MAX"
          :error="error"
          @keydown="submitOnShortcut"
        />
      </div>
      <div class="flex gap-2">
        <BaseButton variant="secondary" size="sm" :disabled="isSaving" @click="$emit('cancel')">
          취소
        </BaseButton>
        <BaseButton type="submit" size="sm" :loading="isSaving" loading-text="저장 중…"
          >저장</BaseButton
        >
      </div>
    </form>
    <!-- 줄바꿈을 그대로 보인다. 본문은 글자로만 그리므로(v-html 아님) 스크립트가 실행되지 않는다. -->
    <p v-else class="text-sm wrap-anywhere whitespace-pre-wrap text-ink">
      <span v-if="comment.replyTo" class="mr-1 font-semibold text-primary-600"
        >@{{ comment.replyTo }}</span
      >{{ comment.body }}
    </p>
  </div>
</template>
