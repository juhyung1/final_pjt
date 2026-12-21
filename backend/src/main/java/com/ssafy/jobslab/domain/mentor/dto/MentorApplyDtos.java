package com.ssafy.jobslab.domain.mentor.dto;

import java.time.LocalDateTime;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** 멘토 신청 API(WT-07)의 요청·응답 모양. */
public final class MentorApplyDtos {

	public static final int FIELD_MAX = 30;
	public static final int CAREER_MAX = 100;
	public static final int INTRO_MAX = 500;
	public static final int REASON_MAX = 200;

	private MentorApplyDtos() {
	}

	/** 신청 요청. 앞뒤 공백을 뗀 뒤의 길이도 서비스가 다시 검사한다. */
	public record ApplyRequest(
			@NotBlank(message = "분야를 적어 주세요.") @Size(max = FIELD_MAX, message = "분야는 30자까지 적을 수 있어요.") String field,
			@NotBlank(message = "경력을 한 줄로 적어 주세요.") @Size(max = CAREER_MAX, message = "경력은 100자까지 적을 수 있어요.") String career,
			@NotBlank(message = "소개를 적어 주세요.") @Size(max = INTRO_MAX, message = "소개는 500자까지 적을 수 있어요.") String intro) {
	}

	/** 반려 요청. 본문 자체가 없어도 되고, 있으면 사유는 200자 이하다. */
	public record RejectRequest(@Size(max = REASON_MAX, message = "사유는 200자까지 적을 수 있어요.") String reason) {
	}

	/**
	 * 내 신청 한 건(내 최근 신청 조회·신청 응답). SELECT 칸 순서가 생성자 순서다(MentorApplyMapper.xml).
	 */
	public record MyApplication(long id, String field, String career, String intro, String status, String rejectReason,
			LocalDateTime reviewedAt, LocalDateTime createdAt) {
	}

	/** 운영자 목록 한 줄. 신청자의 닉네임·아이디를 함께 준다. 탈퇴한 회원의 신청은 목록에서 빠진다. */
	public record AdminItem(long id, long userId, String loginId, String nickname, String field, String career, String intro,
			String status, String rejectReason, LocalDateTime reviewedAt, LocalDateTime createdAt) {
	}

	/** 승인·반려 처리에 쓰는 신청자 정보. */
	public record Target(long id, long userId, String status) {
	}
}
