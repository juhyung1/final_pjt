package com.ssafy.jobslab.domain.auth.dto;

import java.time.LocalDateTime;

/** A-04 회원 권한 API(JOB-59)의 요청·응답 모양. */
public final class AdminUserDtos {

	private AdminUserDtos() {
	}

	/**
	 * 회원 목록 한 줄이자 역할 변경 응답. 비밀번호 해시·이름·상태는 보내지 않는다.
	 * MyBatis 가 SELECT 칸 순서대로 생성자에 넣는다 (AdminUserMapper.xml 과 순서를 맞춘다).
	 */
	public record UserItem(long id, String loginId, String nickname, String role, LocalDateTime createdAt) {
	}

	/** 역할 변경 요청. role 은 USER·MENTOR 만 받는다. */
	public record RoleRequest(String role) {
	}

}
