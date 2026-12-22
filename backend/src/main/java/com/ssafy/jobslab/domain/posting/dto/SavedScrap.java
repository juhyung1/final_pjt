package com.ssafy.jobslab.domain.posting.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * 관심 공고 한 건. 등록 공고(postingId)와 실시간 공공기관 공고(livePostingId) 중 하나만 값이 있다.
 * id 는 각자의 표(scrap·live_scrap)의 번호라 두 종류가 겹칠 수 있다. 고치기·지우기는 종류에 맞는 주소로 보낸다.
 * expired·scheduleAdded 는 /api/scraps 의 Scrap 과 같은 뜻이다.
 */
public record SavedScrap(long id, Long postingId, Long livePostingId, String title, String company, LocalDate expiresAt,
		boolean expired, String reason, String note, LocalDateTime savedAt, boolean scheduleAdded) {
}
