package com.ssafy.jobslab.domain.posting.service;

import java.util.Objects;
import java.util.Set;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.posting.dto.RequirementReviewDtos.ReviewItem;
import com.ssafy.jobslab.domain.posting.dto.RequirementReviewDtos.ReviewRequest;
import com.ssafy.jobslab.domain.posting.dto.RequirementReviewDtos.StoredRow;
import com.ssafy.jobslab.domain.posting.mapper.RequirementReviewMapper;
import com.ssafy.jobslab.global.dto.PageResponse;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * JL05 요구 역량 검수 (A-02). 승인·수정한 요구만 공고 상세·검색·공백 분석·AI 입력에 쓰인다.
 * 값을 하나라도 바꾸면 APPROVED 로 보내도 EDITED 로 저장한다 (AI 추출 품질을 따로 셀 수 있게).
 */
@Service
@Transactional
public class RequirementReviewService {

	static final int MAX_PAGE_SIZE = 50;
	static final Set<String> FILTER_STATUSES = Set.of("PENDING", "APPROVED", "EDITED", "EXCLUDED");
	static final Set<String> REVIEW_STATUSES = Set.of("APPROVED", "EDITED", "EXCLUDED");
	static final Set<String> TYPES = Set.of("REQUIRED", "PREFERRED", "UNSPECIFIED");

	private final RequirementReviewMapper mapper;

	public RequirementReviewService(RequirementReviewMapper mapper) {
		this.mapper = mapper;
	}

	@Transactional(readOnly = true)
	public PageResponse<ReviewItem> list(String reviewStatus, Long postingId, int page, int size) {
		if (!FILTER_STATUSES.contains(reviewStatus)) {
			throw badRequest("INVALID_REVIEW_STATUS", "reviewStatus 는 PENDING·APPROVED·EDITED·EXCLUDED 중 하나로 주세요.");
		}
		if (page < 0 || size < 1 || size > MAX_PAGE_SIZE) {
			throw badRequest("INVALID_PAGE", "page 는 0 이상, size 는 1~" + MAX_PAGE_SIZE + " 사이로 주세요.");
		}
		return new PageResponse<>(mapper.findItems(reviewStatus, postingId, page * size, size), page, size,
				mapper.countItems(reviewStatus, postingId));
	}

	public ReviewItem review(long id, ReviewRequest request) {
		if (!REVIEW_STATUSES.contains(request.reviewStatus())) {
			throw badRequest("INVALID_REVIEW_STATUS", "reviewStatus 는 APPROVED·EDITED·EXCLUDED 중 하나로 주세요.");
		}
		if (request.requirementType() != null && !TYPES.contains(request.requirementType())) {
			throw badRequest("INVALID_REQUIREMENT_TYPE", "requirementType 은 REQUIRED·PREFERRED·UNSPECIFIED 중 하나로 주세요.");
		}
		StoredRow stored = mapper.findStored(id)
				.orElseThrow(() -> ApiException.notFound("REQUIREMENT_NOT_FOUND", "요구 역량을 찾을 수 없어요."));

		Long competencyId = stored.competencyId();
		Long skillId = stored.skillId();
		if (request.skillId() != null) { // 기술을 고르면 역량은 그 기술의 역량을 쓴다
			long skillCompetency = mapper.findSkillCompetency(request.skillId())
					.orElseThrow(() -> badRequest("SKILL_NOT_FOUND", "없는 기술이에요."));
			if (request.competencyId() != null && request.competencyId() != skillCompetency) {
				throw badRequest("SKILL_COMPETENCY_MISMATCH", "기술과 역량이 맞지 않아요. 기술만 보내거나 그 기술의 역량을 보내 주세요.");
			}
			skillId = request.skillId();
			competencyId = null;
		} else if (request.competencyId() != null) { // 역량만 고르면 기술 없는 요구가 된다
			if (!mapper.existsCompetency(request.competencyId())) {
				throw badRequest("COMPETENCY_NOT_FOUND", "없는 역량이에요.");
			}
			competencyId = request.competencyId();
			skillId = null;
		}
		String type = request.requirementType() != null ? request.requirementType() : stored.requirementType();

		boolean changed = !Objects.equals(competencyId, stored.competencyId())
				|| !Objects.equals(skillId, stored.skillId()) || !type.equals(stored.requirementType());
		String status = "APPROVED".equals(request.reviewStatus()) && changed ? "EDITED" : request.reviewStatus();
		mapper.update(id, competencyId, skillId, type, status);
		return mapper.findItem(id).orElseThrow();
	}

	private static ApiException badRequest(String code, String message) {
		return new ApiException(HttpStatus.BAD_REQUEST, code, message);
	}

}
