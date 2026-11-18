package com.jecheol.community.dto;

import com.jecheol.member.dto.MemberSummary;

import java.time.LocalDateTime;

/** comments × users 한 행 */
public class CommentRow {

    private Long commentId;
    private Long postId;
    private Long userId;
    private String nickname;
    private String userStatus;
    private String content;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public CommentResponse toResponse(Long viewerId) {
        return new CommentResponse(commentId, postId, MemberSummary.of(userId, nickname, userStatus), content,
                createdAt, updatedAt, viewerId != null && viewerId.equals(userId));
    }

    public Long getCommentId() { return commentId; }
    public void setCommentId(Long commentId) { this.commentId = commentId; }
    public Long getPostId() { return postId; }
    public void setPostId(Long postId) { this.postId = postId; }
    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }
    public String getNickname() { return nickname; }
    public void setNickname(String nickname) { this.nickname = nickname; }
    public String getUserStatus() { return userStatus; }
    public void setUserStatus(String userStatus) { this.userStatus = userStatus; }
    public String getContent() { return content; }
    public void setContent(String content) { this.content = content; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
