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

	/** 안내 문구. 문구는 화면이 code 로 정하고, NEED_CHECKIN 이면 어느 기록인지 experienceId 를 준다. */
	public record Notice(String code, Long experienceId) {
		public static final String FIRST_EXPERIENCE = "FIRST_EXPERIENCE";
		public static final String NEED_CHECKIN = "NEED_CHECKIN";
	}

	public record RecentExperience(long id, LocalDate doneDate, String type, String task) {
	}

	public record HomeExperiment(long id, String task, String status, String jobRoleName, int budgetMinutes) {
	}

	public record SavedPostingRow(long postingId, String title, String company, LocalDate expiresAt) {
	}

	/** 저장 공고. 제목·회사·마감일은 스크랩 목록(GET /api/scraps)처럼 저장할 때의 스냅샷이다. */
	public record SavedPosting(long postingId, String title, String company, LocalDate expiresAt, boolean expired) {
	}

	public record HomeResponse(List<Notice> notices, List<RecentExperience> recentExperiences,
			List<HomeExperiment> ongoingExperiments, List<HomeExperiment> retroExperiments,
			List<SavedPosting> savedPostings) {
	}

}
