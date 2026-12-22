package com.ssafy.jobslab.domain.posting.dto;

import java.time.LocalDate;
import java.util.List;

/**
 * 실시간 공공기관 공고 한 건. 공공데이터 응답 모양이 바뀌어도 이 형식은 유지한다.
 *
 * @param id 공공데이터 채용공고 일련번호 (recrutPblntSn)
 * @param hireTypes 고용형태 이름들. 예: ["정규직", "무기계약직"]
 * @param recruitType 신입·경력 구분 이름. 예: "신입", "신입+경력"
 * @param regions 근무지역 이름들. 예: ["서울", "충남"]
 * @param endDate 마감일. 상시채용 등으로 없으면 null 이고 목록 맨 뒤에 온다
 * @param sourceUrl 원문 링크. 화면은 새 탭으로 연다
 * @param scrapped 지금 보는 회원이 관심 공고로 저장했는지. 비로그인이면 false
 * @param scrapId 저장했을 때의 live_scrap id. 저장하지 않았으면 null
 */
public record LivePostingItem(
		long id,
		String title,
		String institution,
		List<String> hireTypes,
		String recruitType,
		List<String> regions,
		LocalDate startDate,
		LocalDate endDate,
		String sourceUrl,
		boolean scrapped,
		Long scrapId) {

	public LivePostingItem markScrapped(long scrapId) {
		return new LivePostingItem(id, title, institution, hireTypes, recruitType, regions, startDate, endDate, sourceUrl, true,
				scrapId);
	}
}
