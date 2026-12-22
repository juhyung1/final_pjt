package com.ssafy.jobslab.domain.share.service;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.analysis.dto.AnalysisResponse;
import com.ssafy.jobslab.domain.analysis.dto.AnalysisResponse.ScoreResponse;
import com.ssafy.jobslab.domain.analysis.service.AnalysisService;
import com.ssafy.jobslab.domain.share.dto.ShareDtos;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.PublicShareRow;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.SharedAnalysisResponse;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.SharedCompetency;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.SharedExperience;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.SharedExperienceRow;
import com.ssafy.jobslab.domain.share.mapper.ShareMapper;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * JL15 멘토가 링크 하나로 읽는 공개 조회 (로그인 없음). 읽기 전용이다.
 * <p>
 * 순서: 형식 → (DB) 해시 조회 → 회수 → 만료 → 분석 상태 → 응답 → 열람 횟수. 앞에서 걸리면 DB 를 더 보지 않는다.
 * 형식이 틀린 값·없는 값·회수한 값은 모두 같은 404 SHARE_NOT_FOUND 라 링크가 있었는지 알 수 없다.
 * 응답은 허용 목록 DTO(SharedAnalysisResponse)로만 만든다. AI 브리핑 문장·체크아웃·결과물 링크·각종 id 는 읽지도 않는다.
 * 토큰 원문은 어디에도 남기지 않는다(로그 포함). 조회 쿼리는 SELECT 뿐이고, 쓰기는 마지막의 열람 횟수 증가 한 문장이다.
 */
@Service
public class SharedViewService {

	private final ShareMapper mapper;
	private final AnalysisService analyses;

	public SharedViewService(ShareMapper mapper, AnalysisService analyses) {
		this.mapper = mapper;
		this.analyses = analyses;
	}

	/** 토큰이 형식에 맞고 살아 있으면 공유한 분석을 허용 목록 응답으로 돌려주고 열람 횟수를 올린다. */
	@Transactional
	public SharedAnalysisResponse view(String token) {
		if (!ShareTokens.isWellFormed(token)) {
			throw notFound();
		}
		PublicShareRow share = mapper.findByTokenHash(ShareTokens.hash(token)).orElseThrow(SharedViewService::notFound);
		if (share.revokedAt() != null) {
			throw notFound();
		}
		LocalDateTime now = ShareService.now();
		if (!share.expiresAt().isAfter(now)) {
			throw new ApiException(HttpStatus.GONE, "SHARE_EXPIRED", "링크가 만료됐어요. 보낸 사람에게 새 링크를 요청하세요.");
		}
		AnalysisResponse analysis = loadAnalysis(share);
		ScoreResponse score = analysis.scores().stream().filter(s -> s.jobRoleId() == share.jobRoleId()).findFirst()
				.orElseThrow(SharedViewService::unavailable);
		if ("INVALIDATED".equals(analysis.status())) {
			throw unavailable();
		}
		List<SharedExperience> experiences = share.includeExperiences()
				? experiences(mapper.findSharedExperiences(share.snapshotId(), share.jobRoleId()))
				: null;
		SharedAnalysisResponse response = new SharedAnalysisResponse(score.jobRoleName(), analysis.periodStart(),
				analysis.periodEnd(), analysis.status(), score.experienceScore(), score.preferenceScore(), score.quadrant(),
				score.holdReason(), score.evidenceCount(), share.showNickname() ? share.ownerNickname() : ShareDtos.ANONYMOUS_NAME,
				share.expiresAt(), experiences);
		mapper.recordView(share.id(), now);
		return response;
	}

	/** 분석이 지워졌다면(탈퇴하면 공유도 지워지므로 거의 없다) 근거가 사라진 것과 같은 410 으로 답한다. */
	private AnalysisResponse loadAnalysis(PublicShareRow share) {
		try {
			return analyses.getAnalysis(share.ownerId(), share.snapshotId());
		} catch (ApiException e) {
			if (e.getStatus() == HttpStatus.NOT_FOUND) {
				throw unavailable();
			}
			throw e;
		}
	}

	private static List<SharedExperience> experiences(List<SharedExperienceRow> rows) {
		Map<Long, List<SharedExperienceRow>> byExperience = new LinkedHashMap<>();
		for (SharedExperienceRow row : rows) {
			byExperience.computeIfAbsent(row.experienceId(), k -> new ArrayList<>()).add(row);
		}
		List<SharedExperience> result = new ArrayList<>();
		for (List<SharedExperienceRow> group : byExperience.values()) {
			SharedExperienceRow first = group.getFirst();
			result.add(new SharedExperience(first.doneDate(), first.type(), first.task(),
					group.stream().map(r -> new SharedCompetency(r.competencyName(), r.level())).toList()));
		}
		return result;
	}

	private static ApiException notFound() {
		return ApiException.notFound("SHARE_NOT_FOUND", "이 링크는 볼 수 없어요. 링크가 틀렸거나 주인이 닫았을 수 있어요.");
	}

	private static ApiException unavailable() {
		return new ApiException(HttpStatus.GONE, "SHARE_UNAVAILABLE", "공유한 분석의 근거가 지워져서 더는 볼 수 없어요.");
	}

}
