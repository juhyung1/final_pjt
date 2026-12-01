package com.ssafy.jobslab.domain.posting.dto;

import java.time.LocalDateTime;
import java.util.List;

import com.ssafy.jobslab.global.client.publicdata.PublicRecruitment;

/**
 * 실시간 공공기관 공고 목록 (S-19 실시간 탭).
 *
 * @param content 마감 임박순. 키워드는 제목·기관명에서 찾는다.
 * @param fetchedAt 공공데이터포털에서 마지막으로 받아 온 시각
 * @param stale true 면 최신 호출이 실패해서 마지막 성공 데이터를 준 것. 화면은 "최신이 아닐 수 있어요"를 띄운다.
 */
public record LivePostingResponse(List<PublicRecruitment> content, LocalDateTime fetchedAt, boolean stale) {
}
