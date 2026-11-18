package com.jecheol.community.dto;

/** comments INSERT 파라미터 */
public class CommentWrite {

    private Long commentId;
    private Long postId;
    private Long userId;
    private String content;

    public Long getCommentId() { return commentId; }
    public void setCommentId(Long commentId) { this.commentId = commentId; }
    public Long getPostId() { return postId; }
    public void setPostId(Long postId) { this.postId = postId; }
    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }
    public String getContent() { return content; }
    public void setContent(String content) { this.content = content; }
}
