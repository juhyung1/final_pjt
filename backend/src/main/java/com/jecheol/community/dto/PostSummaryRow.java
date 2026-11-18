package com.jecheol.community.dto;

import com.jecheol.member.dto.MemberSummary;

import java.time.LocalDateTime;

/** posts × users × challenges 조회 한 행 → PostSummary */
public class PostSummaryRow {

    private Long postId;
    private String category;
    private String title;
    private Long userId;
    private String nickname;
    private String userStatus;
    private Long challengeId;
    private String challengeTitle;
    private int commentCount;
    private LocalDateTime createdAt;

    public PostSummary toSummary() {
        return new PostSummary(postId, category, title, MemberSummary.of(userId, nickname, userStatus),
                challengeId == null ? null : new PostSummary.ChallengeRef(challengeId, challengeTitle),
                commentCount, createdAt);
    }

    public Long getPostId() { return postId; }
    public void setPostId(Long postId) { this.postId = postId; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }
    public String getNickname() { return nickname; }
    public void setNickname(String nickname) { this.nickname = nickname; }
    public String getUserStatus() { return userStatus; }
    public void setUserStatus(String userStatus) { this.userStatus = userStatus; }
    public Long getChallengeId() { return challengeId; }
    public void setChallengeId(Long challengeId) { this.challengeId = challengeId; }
    public String getChallengeTitle() { return challengeTitle; }
    public void setChallengeTitle(String challengeTitle) { this.challengeTitle = challengeTitle; }
    public int getCommentCount() { return commentCount; }
    public void setCommentCount(int commentCount) { this.commentCount = commentCount; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
