package com.jecheol.member.dto;

/** users 테이블 한 행 (MyBatis 매핑용). 비밀번호 해시가 있으니 응답으로 직접 내보내지 않는다. */
public class MemberRow {

    private Long userId;
    private String loginId;
    private String passwordHash;
    private String name;
    private String nickname;
    private String role;
    private String status;
    private int tokenVersion;
    private boolean allergyConfigured;

    public boolean isActive() {
        return "ACTIVE".equals(status);
    }

    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }
    public String getLoginId() { return loginId; }
    public void setLoginId(String loginId) { this.loginId = loginId; }
    public String getPasswordHash() { return passwordHash; }
    public void setPasswordHash(String passwordHash) { this.passwordHash = passwordHash; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getNickname() { return nickname; }
    public void setNickname(String nickname) { this.nickname = nickname; }
    public String getRole() { return role; }
    public void setRole(String role) { this.role = role; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public int getTokenVersion() { return tokenVersion; }
    public void setTokenVersion(int tokenVersion) { this.tokenVersion = tokenVersion; }
    public boolean isAllergyConfigured() { return allergyConfigured; }
    public void setAllergyConfigured(boolean allergyConfigured) { this.allergyConfigured = allergyConfigured; }
}
