package com.ssafy.jobslab.global.client.publicdata;

import java.time.LocalDate;

/** 공공기관 채용정보 한 건. 응답 필드 중 실시간 탭(목록·상세·관심 저장)에 쓰는 것만 담는다. */
public record PublicRecruitment(
		long id,
		String title,
		String institution,
		String hireTypes,
		String recruitType,
		String regions,
		LocalDate startDate,
		LocalDate endDate,
		String sourceUrl,
		Detail detail) {

	public PublicRecruitment(long id, String title, String institution, String hireTypes, String recruitType,
			String regions, LocalDate startDate, LocalDate endDate, String sourceUrl) {
		this(id, title, institution, hireTypes, recruitType, regions, startDate, endDate, sourceUrl, Detail.EMPTY);
	}

	/**
	 * 상세 화면과 관심 저장 사본에서만 쓰는 값이다. 목록 응답에는 넣지 않는다.
	 * 긴 글(지원자격·우대·우대 조건·전형절차·결격사유)은 클라이언트가 {@link PublicRecruitmentClient#MAX_TEXT} 자에서 자른다.
	 */
	public record Detail(
			String qualification,
			String preference,
			String preferenceCondition,
			String process,
			String disqualification,
			String education,
			Integer headcount,
			String ncsNames,
			boolean substitute) {

		public static final Detail EMPTY = new Detail(null, null, null, null, null, null, null, null, false);
	}
}
