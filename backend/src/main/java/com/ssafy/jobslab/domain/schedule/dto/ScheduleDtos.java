package com.ssafy.jobslab.domain.schedule.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * JL20 내 일정 요청·응답과 DB 행 (WD-05). 설계: docs/직무실험실_ERD_초안_v1.3.md ⑧
 * <p>
 * 일정은 S-34 에만 보인다. 분석 점수·AI 브리핑·공유·홈은 user_schedule 테이블을 읽지 않는다(ScheduleIsolationTest 가 지킨다).
 * 마감 D-1 알림(이인지)은 나중에 이 테이블의 날짜를 읽는다. type 값 목록은 DB CHECK 가 없어서 서버가 검사한다.
 */
public final class ScheduleDtos {

	public static final String DEADLINE = "DEADLINE";
	/** 일정 종류. 이 세 가지만 받는다(대문자 그대로). */
	public static final List<String> TYPES = List.of(DEADLINE, "INTERVIEW", "ETC");
	public static final int TITLE_MAX = 100;
	public static final int MEMO_MAX = 500;
	/** 한 번에 읽을 수 있는 날짜 범위(from·to 를 모두 센 날 수). 1년(윤년 포함)이다. */
	public static final int MAX_RANGE_DAYS = 366;
	/** 한 사람이 가질 수 있는 일정 수. 범위 조회가 쪽 없이 전부 돌려주므로 응답 크기를 이 수로 막는다. */
	public static final int MAX_PER_USER = 500;
	/** DB DATE 가 받는 범위(MySQL 은 1000년 이후)보다 좁게 잡은 날짜 범위. 틀린 연도가 500 이 되지 않게 한다. */
	public static final LocalDate DATE_MIN = LocalDate.of(2000, 1, 1);
	public static final LocalDate DATE_MAX = LocalDate.of(2100, 12, 31);

	private ScheduleDtos() {
	}

	/**
	 * 일정 만들기(POST)와 바꾸기(PATCH)가 쓰는 같은 요청이다. PATCH 도 작성과 같은 칸을 모두 보낸다(게시글·관심 공고 수정과 같다).
	 * 안 보낸 scheduleTime·memo·postingId 는 비운다.
	 * livePostingId(실시간 공공기관 공고 면접 일정, 12/22)는 만들 때만 받는다. postingId 와 함께 줄 수 없고, 바꾸기는 이미 있는 연결을 그대로 둔다.
	 * type·scheduleDate·scheduleTime 은 값 검사가 모자라면 400 INVALID_SCHEDULE_* 이라 문자열로 받는다(읽을 수 없는 값이 BAD_REQUEST 로 뭉개지지 않게).
	 * title 이 비었거나 100자를 넘고 memo 가 500자를 넘으면 400 VALIDATION_FAILED(fieldErrors 에 칸 이름).
	 */
	public record WriteRequest(String type,
			@NotBlank(message = "제목을 입력해 주세요.") @Size(max = TITLE_MAX, message = "제목은 100자까지 적을 수 있어요.") String title,
			String scheduleDate, String scheduleTime,
			@Size(max = MEMO_MAX, message = "메모는 500자까지 적을 수 있어요.") String memo,
			@Positive(message = "공고 번호를 확인해 주세요.") Long postingId,
			@Positive(message = "공고 번호를 확인해 주세요.") Long livePostingId) {

		/** 실시간 공공기관 공고를 연결하지 않는 요청. */
		public WriteRequest(String type, String title, String scheduleDate, String scheduleTime, String memo, Long postingId) {
			this(type, title, scheduleDate, scheduleTime, memo, postingId, null);
		}
	}

	/**
	 * 일정 한 건. scheduleTime 은 "HH:mm"(없으면 null, 시각 미정), postingTitle·company 는 연결한 등록 공고의 지금 제목과 회사다(연결하지 않았으면 null).
	 * livePostingId 는 실시간 공공기관 공고를 저장하거나 그 공고의 면접 일정으로 만든 일정이 가리키는 번호다. 그 밖의 일정은 키를 아예 넣지 않아 응답이 전과 같다.
	 * 응답에는 회원 id 가 없다.
	 */
	public record ScheduleItem(long id, String type, String title, LocalDate scheduleDate, String scheduleTime, String memo,
			Long postingId, String postingTitle, String company, @JsonInclude(JsonInclude.Include.NON_NULL) Long livePostingId) {
	}

	/** 날짜 범위의 일정 목록. 날짜, 시각(미정이 먼저), id 순서. */
	public record ScheduleListResponse(List<ScheduleItem> items) {
	}

	// ---- DB 행. SELECT 칸 순서를 ScheduleMapper.xml 과 맞춘다 (결과는 record 생성자에 칸 순서대로 들어간다). ----

	public record ScheduleRow(long id, String type, String title, LocalDate scheduleDate, LocalTime scheduleTime, String memo,
			Long postingId, String postingTitle, String company, Long livePostingId) {
	}

	/** 자동 마감 일정을 맞출 때 읽는 공고의 지금 값. */
	public record PostingDeadline(String company, String title, LocalDate expiresAt) {
	}

	/** 새 일정 행. 만든 뒤 id 가 채워진다. */
	public static final class ScheduleWrite {

		private Long id;
		private final long userId;
		private final Long postingId;
		private final Long livePostingId;
		private final String type;
		private final String title;
		private final LocalDate scheduleDate;
		private final LocalTime scheduleTime;
		private final String memo;
		private final LocalDateTime now;

		public ScheduleWrite(long userId, Long postingId, Long livePostingId, String type, String title, LocalDate scheduleDate,
				LocalTime scheduleTime, String memo, LocalDateTime now) {
			this.userId = userId;
			this.postingId = postingId;
			this.livePostingId = livePostingId;
			this.type = type;
			this.title = title;
			this.scheduleDate = scheduleDate;
			this.scheduleTime = scheduleTime;
			this.memo = memo;
			this.now = now;
		}

		public Long getId() {
			return id;
		}

		public void setId(Long id) {
			this.id = id;
		}

		public long getUserId() {
			return userId;
		}

		public Long getPostingId() {
			return postingId;
		}

		public Long getLivePostingId() {
			return livePostingId;
		}

		public String getType() {
			return type;
		}

		public String getTitle() {
			return title;
		}

		public LocalDate getScheduleDate() {
			return scheduleDate;
		}

		public LocalTime getScheduleTime() {
			return scheduleTime;
		}

		public String getMemo() {
			return memo;
		}

		public LocalDateTime getNow() {
			return now;
		}

	}

}
