package com.ssafy.jobslab.domain.notification.event;

/**
 * 글에 댓글이 달렸다. PostService.addComment 가 댓글을 저장한 뒤 발행한다.
 * 받는 사람은 글 작성자(post.author_id), 대상은 POST postId, 행위자는 commenterId 다.
 * 답글이면 rootCommentId 가 원댓글 id 이고, 원댓글 작성자도 COMMENT_REPLIED 를 받는다(원댓글 작성자가 글 작성자면 그 알림 하나만).
 */
public record PostCommentedEvent(long commentId, long postId, long commenterId, Long rootCommentId) {
}
