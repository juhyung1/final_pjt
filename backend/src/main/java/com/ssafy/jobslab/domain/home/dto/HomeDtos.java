package com.ssafy.jobslab.domain.home.dto;

import java.time.LocalDate;
import java.util.List;

/**
 * 홈(JL12) 응답. 필드 이름은 프론트 frontend/src/api/home.js 의 normalizeHome 이 읽는 이름과 같다.
 * Row 로 끝나는 record 는 Mapper 가 SELECT 칸 순서대로 채운다(HomeMapper.xml 과 순서를 맞춘다).
 */
public final class HomeDtos {

	private HomeDtos() {
	}

	/**
	 * 안내 문구. 문구는 화면이 code 로 정하고, NEED_CHECKIN 이면 어느 기록인지 experienceId·제목·날짜를 준다(FIRST_EXPERIENCE 는 셋 다 null).
	 * 최근 기록 3건보다 오래된 기록일 수 있어 화면이 recentExperiences 에서 찾지 못하므로 여기서 함께 준다.
	 */
	public record Notice(String code, Long experienceId, String experienceTitle, LocalDate experienceDate) {
		public static final String FIRST_EXPERIENCE = "FIRST_EXPERIENCE";
		public static final String NEED_CHECKIN = "NEED_CHECKIN";
	}

	/** 체크아웃이 없는 기록. title 은 제목이고, 제목이 없으면 한 일의 앞 100자다. */
	public record ExperienceWithoutCheckin(long id, String title, LocalDate doneDate) {
	}

	public record RecentExperience(long id, LocalDate doneDate, String type, String task) {
	}

	public record HomeExperiment(long id, String task, String status, String jobRoleName, int budgetMinutes) {
	}

	public record SavedPostingRow(Long postingId, String title, String company, LocalDate expiresAt,
			String applicationStatus, String applicationMemo, Long livePostingId) {
	}

	/**
	 * 저장 공고. 제목·회사·마감일은 관심 공고 목록(GET /api/saved-postings)처럼 저장할 때의 스냅샷이다.
	 * 실시간 공공기관 공고는 postingId 가 null 이고 livePostingId 를 가진다(지원 상태는 live_application 에서 읽는다).
	 * applicationStatus·applicationMemo 는 내 공고 관리(지원 상태)에 이 공고가 있을 때만 채우고, 없으면 둘 다 null 이다.
	 * 표시만 하며 수정은 내 공고 관리(application API)에서 한다.
	 */
	public record SavedPosting(Long postingId, String title, String company, LocalDate expiresAt, boolean expired,
			String applicationStatus, String applicationMemo, Long livePostingId) {
	}

	public record HomeResponse(List<Notice> notices, List<RecentExperience> recentExperiences,
			List<HomeExperiment> ongoingExperiments, List<HomeExperiment> retroExperiments,
			List<SavedPosting> savedPostings) {
	}

}
