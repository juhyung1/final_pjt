package com.ssafy.jobslab.domain.team.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

/**
 * JL11 팀 초대·작업 피드백 요청·응답과 DB 행 (WD-01). 설계: docs/ares-0410/decisions/2026-12-04-JL11-팀-초대-피드백-설계.md
 * <p>
 * 값 검사는 DB CHECK 가 아니라 여기와 서비스가 한다(팀 이름 1~30자, 피드백 1~500자, 초대 코드 8자 형식).
 * 응답에는 닉네임만 담는다. 이름(name)·로그인 아이디는 어떤 응답에도 넣지 않는다.
 */
public final class TeamDtos {

	public static final int MAX_NAME = 30;
	public static final int MAX_FEEDBACK = 500;
	/** 한 팀의 정원 (설계 7절 질문 6 기본값). */
	public static final int MAX_MEMBERS = 10;
	public static final int CODE_LENGTH = 8;
	/** 초대 코드 글자: 헷갈리는 0·O·1·I 를 뺀 대문자 24자 + 숫자 8자 = 32종. */
	public static final String CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
	/** 입력은 소문자도 받아 서비스가 대문자로 바꾼다. 위 글자 밖이거나 8자가 아니면 400. */
	public static final String CODE_INPUT_PATTERN = "^[A-HJ-NP-Za-hj-np-z2-9]{8}$";
	public static final String WITHDRAWN_NICKNAME = "탈퇴한 사용자";

	private TeamDtos() {
	}

	public record TeamRequest(
			@NotBlank(message = "팀 이름을 적어 주세요.") @Size(max = MAX_NAME, message = "팀 이름은 30자까지 쓸 수 있어요.") String name) {
	}

	public record JoinRequest(
			@NotNull(message = "초대 코드를 적어 주세요.") @Pattern(regexp = CODE_INPUT_PATTERN, message = "초대 코드는 영문 대문자와 숫자 8자예요.") String inviteCode) {
	}

	public record ShareRequest(@NotNull(message = "경험 기록을 골라 주세요.") @Positive Long experienceId) {
	}

	public record FeedbackRequest(
			@NotBlank(message = "피드백을 적어 주세요.") @Size(max = MAX_FEEDBACK, message = "피드백은 500자까지 쓸 수 있어요.") String body) {
	}

	/** 팀원 한 줄. me 는 지금 보는 회원 본인인지. */
	public record Member(long id, String nickname, boolean me) {
	}

	/** 팀 만들기·합류·내 팀 조회가 같은 모양을 돌려준다. 설계 4.2의 {id, name, inviteCode, memberCount} 에 members 를 더한 것. */
	public record TeamResponse(long id, String name, String inviteCode, int memberCount, List<Member> members) {
	}

	/** 공유 켜기·끄기 결과. */
	public record ShareResponse(long experienceId, boolean shared) {
	}

	public record Owner(long id, String nickname) {
	}

	public record CompetencyTag(long competencyId, String name, int level) {
	}

	/** 팀에 공유된 경험 한 줄. 체크아웃·결과물 링크(output_link)는 일부러 없다. mine 은 내 경험인지. */
	public record SharedItem(long experienceId, Owner owner, LocalDate doneDate, String type, String task,
			List<CompetencyTag> competencies, long feedbackCount, boolean mine) {
	}

	/**
	 * 피드백 작성자. 탈퇴한 회원은 id 없이 "탈퇴한 사용자"(댓글 author 와 같은 규칙).
	 * left: 작성자가 이 피드백이 쓰인 팀을 나가 지금은 그 팀의 팀원이 아닌지(다른 팀에 들어갔어도 true). 탈퇴한 회원은 withdrawn 으로만
	 * 나타내므로 false 다. 화면은 true 일 때 닉네임 옆에 "(나간 팀원)" 을 붙인다.
	 */
	public record FeedbackAuthor(Long id, String nickname, boolean withdrawn, boolean left) {

		public static FeedbackAuthor of(long id, String nickname, String status, boolean left) {
			if (!"ACTIVE".equals(status)) {
				return new FeedbackAuthor(null, WITHDRAWN_NICKNAME, true, false);
			}
			return new FeedbackAuthor(id, nickname, false, left);
		}

	}

	/** updatedAt: 작성자가 글을 고친 시각(고친 적 없으면 null, 12/21). */
	public record FeedbackItem(long id, FeedbackAuthor author, String body, boolean adopted, LocalDateTime createdAt,
			boolean mine, LocalDateTime updatedAt) {
	}

	/** shared: 이 경험이 지금 내 팀에 공유 중인지(주인 화면의 공유 켜기·끄기 상태). */
	public record FeedbackList(boolean shared, List<FeedbackItem> items) {
	}

	// ---- DB 행. SELECT 칸 순서를 TeamMapper.xml 과 맞춘다 (결과는 record 생성자에 칸 순서대로 들어간다). ----

	public record TeamRow(long id, String name, String inviteCode) {
	}

	public record MemberRow(long userId, String nickname) {
	}

	/** 공유 목록 한 줄(역량 제외). */
	public record SharedRow(long experienceId, long ownerId, String ownerNickname, LocalDate doneDate, String type,
			String task, long feedbackCount) {
	}

	public record CompetencyRow(long experienceId, long competencyId, String name, int level) {
	}

	/** 잠근 경험 행의 주인과 판(revision). */
	public record ExperienceLock(long userId, int revision) {
	}

	/** 잠근 피드백 행. adopted 는 잠근 뒤에 읽은 채택 여부라서, 채택 알림을 이 값이 false 였을 때만 보낸다. */
	public record FeedbackLock(long experienceId, long teamId, long authorId, boolean adopted) {
	}

	/** authorLeft: 작성자가 이 피드백의 팀(peer_feedback.team_id)에 team_member 행이 없는지. */
	public record FeedbackRow(long id, long authorId, String authorNickname, String authorStatus, boolean authorLeft,
			String body, boolean adopted, LocalDateTime createdAt, LocalDateTime updatedAt) {
	}

	/** team INSERT 값. INSERT 후 id 가 채워진다(useGeneratedKeys). */
	public static class TeamWrite {
		private Long id;
		private final String name;
		private final String inviteCode;
		private final long createdBy;

		public TeamWrite(String name, String inviteCode, long createdBy) {
			this.name = name;
			this.inviteCode = inviteCode;
			this.createdBy = createdBy;
		}

		public Long getId() { return id; }
		public void setId(Long id) { this.id = id; }
		public String getName() { return name; }
		public String getInviteCode() { return inviteCode; }
		public long getCreatedBy() { return createdBy; }
	}

	/** peer_feedback INSERT 값. */
	public static class FeedbackWrite {
		private Long id;
		private final long experienceId;
		private final long teamId;
		private final long authorId;
		private final String body;
		private final int experienceRevision;

		public FeedbackWrite(long experienceId, long teamId, long authorId, String body, int experienceRevision) {
			this.experienceId = experienceId;
			this.teamId = teamId;
			this.authorId = authorId;
			this.body = body;
			this.experienceRevision = experienceRevision;
		}

		public Long getId() { return id; }
		public void setId(Long id) { this.id = id; }
		public long getExperienceId() { return experienceId; }
		public long getTeamId() { return teamId; }
		public long getAuthorId() { return authorId; }
		public String getBody() { return body; }
		public int getExperienceRevision() { return experienceRevision; }
	}

}
