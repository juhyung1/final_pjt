package com.jecheol.member.dto;

/** users 한 행 → MemberSummary (팔로워·팔로잉 목록) */
public class MemberSummaryRow {

    private Long userId;
    private String nickname;
    private String status;

    public MemberSummary toSummary() {
        return MemberSummary.of(userId, nickname, status);
    }

    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }
    public String getNickname() { return nickname; }
    public void setNickname(String nickname) { this.nickname = nickname; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
}
