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
// 수정 중에는 입력칸으로 바뀐다.
interface Props {
  comment: PostComment
  isEditing: boolean
  isSaving: boolean
  error: string
  /** 방금 쓴 댓글이면 바탕이 1초 동안 연한 파랑에서 돌아온다 */
  isNew?: boolean
}

const { isNew = false } = defineProps<Props>()
const editBody = defineModel<string>('editBody', { default: '' })
defineEmits<{
  (e: 'edit', comment: PostComment): void
  (e: 'save', comment: PostComment): void
  (e: 'cancel'): void
  (e: 'remove', comment: PostComment): void
}>()
</script>

<template>
  <div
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
      <div v-if="comment.mine && !isEditing" class="flex gap-2">
        <BaseTextButton size="sm" @click="$emit('edit', comment)">수정</BaseTextButton>
        <BaseTextButton size="sm" tone="danger" @click="$emit('remove', comment)">
          삭제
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
    <p v-else class="text-sm wrap-anywhere whitespace-pre-wrap text-ink">{{ comment.body }}</p>
  </div>
</template>
