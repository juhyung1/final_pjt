import type { ComputedRef, InjectionKey } from 'vue'
import type { useCommentReport } from './useCommentReport'
import type { useComments } from './useComments'

/** 댓글 카드(PostCommentSection)가 묶음(PostCommentThread)에 내려 주는 상태. 묶음마다 같은 값을 속성으로 넘기지 않으려고 쓴다. */
export interface CommentsContext {
  comments: ReturnType<typeof useComments>
  report: ReturnType<typeof useCommentReport>
  isLoggedIn: ComputedRef<boolean>
}

export const COMMENTS_KEY: InjectionKey<CommentsContext> = Symbol('comments')
