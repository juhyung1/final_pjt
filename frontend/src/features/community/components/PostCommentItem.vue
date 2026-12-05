<script setup lang="ts">
import { COMMENT_MAX, formatDateTime, isEdited } from '@/api/posts'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import type { PostComment } from '@/types/community'
import PostAuthor from '@/components/community/PostAuthor.vue'

// S-24 댓글 한 건. 본인 댓글(mine)만 수정·삭제 버튼이 보이고, 수정 중에는 입력칸으로 바뀐다.
interface Props {
  comment: PostComment
  isEditing: boolean
  isSaving: boolean
  error: string
}

defineProps<Props>()
const editBody = defineModel<string>('editBody', { default: '' })
defineEmits<{
  (e: 'edit', comment: PostComment): void
  (e: 'save', comment: PostComment): void
  (e: 'cancel'): void
  (e: 'remove', comment: PostComment): void
}>()
</script>

<template>
  <div class="flex flex-col gap-1 border-b border-line py-3">
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-body-sm text-ink-muted">
      <PostAuthor :author="comment.author" />
      <time :datetime="comment.createdAt ?? undefined">{{
        formatDateTime(comment.createdAt)
      }}</time>
      <span v-if="isEdited(comment)">(수정됨)</span>
    </div>

    <form
      v-if="isEditing"
      class="flex flex-col items-end gap-2"
      @submit.prevent="$emit('save', comment)"
    >
      <div class="w-full">
        <BaseTextarea
          v-model="editBody"
          label="댓글 수정"
          rows="3"
          :maxlength="COMMENT_MAX"
          :error="error"
        />
      </div>
      <div class="flex gap-2">
        <BaseButton type="submit" size="sm" :loading="isSaving">저장</BaseButton>
        <BaseButton variant="ghost" size="sm" :disabled="isSaving" @click="$emit('cancel')">
          취소
        </BaseButton>
      </div>
    </form>
    <template v-else>
      <!-- 줄바꿈을 그대로 보인다. 본문은 글자로만 그리므로(v-html 아님) 스크립트가 실행되지 않는다. -->
      <p class="wrap-anywhere whitespace-pre-wrap">{{ comment.body }}</p>
      <div v-if="comment.mine" class="flex gap-2">
        <BaseButton variant="ghost" size="sm" @click="$emit('edit', comment)">수정</BaseButton>
        <BaseButton variant="ghost" size="sm" @click="$emit('remove', comment)">삭제</BaseButton>
      </div>
    </template>
  </div>
</template>
