package com.ssafy.jobslab.domain.posting.dto;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * 실시간 공공기관 공고 목록 (S-19 실시간 탭).
 *
 * @param content 마감 임박순. 키워드는 제목·기관명에서 찾는다.
 * @param fetchedAt 공공데이터포털에서 마지막으로 받아 온 서울 시각 (초 단위)
 * @param stale true 면 최신 호출이 실패해서 마지막 성공 데이터를 준 것. 화면은 "최신이 아닐 수 있어요"를 띄운다.
 */
public record LivePostingResponse(List<LivePostingItem> content, LocalDateTime fetchedAt, boolean stale) {

	/** 관심 공고로 저장한 것에 표시와 관심 공고 id(공고 번호 → live_scrap id)를 단다. 캐시는 모든 회원이 함께 쓰므로 응답을 만들 때 붙인다. */
	public LivePostingResponse markScrapped(Map<Long, Long> savedIds) {
		if (savedIds.isEmpty()) {
			return this;
		}
		return new LivePostingResponse(content.stream().map(i -> savedIds.containsKey(i.id()) ? i.markScrapped(savedIds.get(i.id())) : i).toList(),
				fetchedAt, stale);
	}
}
