package com.jecheol.community.dto;

import java.time.LocalDateTime;

/** 게시글 상세 조회 한 행 */
public class PostDetailRow extends PostSummaryRow {

    private String content;
    private LocalDateTime updatedAt;

    public PostDetail toDetail(Long viewerId) {
        PostSummary s = toSummary();
        return new PostDetail(s.postId(), s.category(), s.title(), s.author(), s.challenge(), s.commentCount(),
                s.createdAt(), content, updatedAt, viewerId != null && viewerId.equals(getUserId()));
    }

    public String getContent() { return content; }
    public void setContent(String content) { this.content = content; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
