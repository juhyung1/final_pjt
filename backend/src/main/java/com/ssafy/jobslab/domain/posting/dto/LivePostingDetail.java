package com.ssafy.jobslab.domain.posting.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * 실시간 공공기관 공고 상세 (S-20 실시간). 긴 글은 외부에서 받은 그대로의 글자라 화면은 HTML 로 넣지 않는다.
 *
 * @param fields NCS 분야 이름들
 * @param scrapped 지금 보는 회원이 관심 공고로 저장했는지. 비로그인이면 false
 * @param scrapId 저장했을 때의 live_scrap id. 저장하지 않았으면 null
 * @param fromSavedCopy true 면 지금 목록에 없어(마감 등) 저장할 때 복사해 둔 내용을 준 것
 * @param fetchedAt 내용을 받은 서울 시각. 사본이면 저장한 때
 * @param stale true 면 최신 호출이 실패해서 마지막 성공 데이터를 준 것
 */
public record LivePostingDetail(
		long id,
		String title,
		String institution,
		List<String> hireTypes,
		String recruitType,
		List<String> regions,
		LocalDate startDate,
		LocalDate endDate,
		String sourceUrl,
		String qualification,
		String preference,
		String preferenceCondition,
		String process,
		String disqualification,
		String education,
		Integer headcount,
		List<String> fields,
		boolean substitute,
		boolean scrapped,
		Long scrapId,
		boolean fromSavedCopy,
		LocalDateTime fetchedAt,
		boolean stale) {
}
