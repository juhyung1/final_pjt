<script setup lang="ts">
import { inject } from 'vue'
import type { CommentThread, PostComment } from '@/types/community'
import { COMMENTS_KEY } from '../composables/commentsContext'
import PostCommentForm from './PostCommentForm.vue'
import PostCommentItem from './PostCommentItem.vue'

// 원댓글 하나와 그 답글(들여 쓴 목록), 그리고 이 묶음에 답글을 쓰는 입력 줄. 답글은 1단계라 답글의 "답글"도 같은 묶음 끝에 달린다.
// 상태는 댓글 카드가 내려 준다(commentsContext.ts).
interface Props {
  thread: CommentThread
}

defineProps<Props>()
const ctx = inject(COMMENTS_KEY)
if (!ctx) throw new Error('PostCommentThread 는 PostCommentSection 안에서만 쓴다.')
const { comments: c, report } = ctx

// 이 묶음(원댓글 또는 그 답글)에 답글을 쓰는 중이면 입력 줄을 묶음 끝에 연다.
const isReplyingHere = (thread: CommentThread) => {
  const target = c.replyTo.value
  return target != null && (target.id === thread.root.id || target.parentId === thread.root.id)
}
const replyName = (comment: PostComment | null) =>
  comment?.author.kind === 'USER' && !comment.anonymousPostAuthor
    ? `${comment.author.nickname}님에게 답글`
    : '답글 쓰기'
</script>

<template>
  <div class="flex flex-col gap-2">
    <PostCommentItem
      v-model:edit-body="c.editBody.value"
      :comment="thread.root"
      :is-new="c.isNewComment(thread.root.id)"
      :is-editing="c.editingId.value === thread.root.id"
      :is-saving="c.editSaving.value"
      :error="c.editError.value"
      :can-reply="ctx.isLoggedIn.value"
      :can-report="ctx.isLoggedIn.value"
      :is-reported="report.isReported(thread.root.id)"
      @edit="c.startEdit"
      @save="c.saveEdit"
      @cancel="c.editingId.value = null"
      @remove="c.askRemove"
      @reply="c.startReply"
      @report="report.openReport"
    />
    <ul
      v-if="thread.replies.length || isReplyingHere(thread)"
      class="ml-6 flex flex-col gap-2 border-l-2 border-line pl-3"
      :aria-label="`댓글 ${thread.replies.length}개에 달린 답글`"
    >
      <li v-for="reply in thread.replies" :key="reply.id">
        <PostCommentItem
          v-model:edit-body="c.editBody.value"
          :comment="reply"
          :is-new="c.isNewComment(reply.id)"
          :is-editing="c.editingId.value === reply.id"
          :is-saving="c.editSaving.value"
          :error="c.editError.value"
          :can-reply="ctx.isLoggedIn.value"
          :can-report="ctx.isLoggedIn.value"
          :is-reported="report.isReported(reply.id)"
          @edit="c.startEdit"
          @save="c.saveEdit"
          @cancel="c.editingId.value = null"
          @remove="c.askRemove"
          @reply="c.startReply"
          @report="report.openReport"
        />
      </li>
      <li v-if="isReplyingHere(thread)">
        <PostCommentForm
          v-model="c.replyBody.value"
          :label="replyName(c.replyTo.value)"
          :placeholder="replyName(c.replyTo.value)"
          :saving="c.replySaving.value"
          :error="c.replyError.value"
          is-cancelable
          @submit="c.onAddReply"
          @cancel="c.cancelReply"
        />
      </li>
    </ul>
  </div>
</template>
