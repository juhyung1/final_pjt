package com.ssafy.jobslab.domain.posting.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.posting.dto.GapRows.EvidenceRow;
import com.ssafy.jobslab.domain.posting.dto.GapRows.RequirementRow;
import com.ssafy.jobslab.domain.posting.dto.PostingGapResponse;
import com.ssafy.jobslab.domain.posting.dto.PostingGapResponse.CompetencyItem;
import com.ssafy.jobslab.domain.posting.dto.RequirementStatsResponse;
import com.ssafy.jobslab.domain.posting.mapper.PostingGapMapper;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * 경험 공백 분석 (JL06). 직무 공고가 요구하는 역량을 내 경험 기록의 역량 태그와 맞춰
 * 근거 있음 / 기록 없음으로 나눈다. 같은 공고가 한 역량을 여러 번 요구해도 1건으로 센다.
 */
@Service
@Transactional(readOnly = true)
public class PostingGapService {

	private static final String REQUIRED = "REQUIRED";

	private static final Comparator<CompetencyItem> MOST_REQUESTED_FIRST = Comparator
			.comparingInt(CompetencyItem::postingCount).reversed()
			.thenComparing(Comparator.comparingInt(CompetencyItem::requiredPostingCount).reversed())
			.thenComparingLong(CompetencyItem::competencyId);

	private final PostingGapMapper mapper;

	public PostingGapService(PostingGapMapper mapper) {
		this.mapper = mapper;
	}

	public PostingGapResponse analyze(long userId, long jobRoleId) {
		String jobRoleName = jobRoleName(jobRoleId);
		Map<Long, Tally> tallies = new LinkedHashMap<>();
		Set<Long> postings = new HashSet<>();
		tally(jobRoleId, tallies, postings);

		Map<Long, List<Long>> evidence = new LinkedHashMap<>();
		for (EvidenceRow row : mapper.findEvidence(userId)) {
			evidence.computeIfAbsent(row.competencyId(), id -> new ArrayList<>()).add(row.experienceId());
		}

		List<CompetencyItem> gaps = new ArrayList<>();
		List<CompetencyItem> evidenced = new ArrayList<>();
		tallies.forEach((competencyId, tally) -> {
			List<Long> experienceIds = evidence.getOrDefault(competencyId, List.of());
			CompetencyItem item = new CompetencyItem(competencyId, tally.name, tally.postings.size(),
					tally.requiredPostings.size(), percent(tally.postings.size(), postings.size()),
					List.copyOf(experienceIds));
			(experienceIds.isEmpty() ? gaps : evidenced).add(item);
		});
		gaps.sort(MOST_REQUESTED_FIRST);
		evidenced.sort(MOST_REQUESTED_FIRST);

		return new PostingGapResponse(jobRoleId, jobRoleName, postings.size(), mapper.countExperiences(userId) > 0,
				gaps, evidenced);
	}

	/** 직무 공고가 요구하는 역량의 비율. 회원 정보는 쓰지 않아 비회원도 볼 수 있다. 세는 규칙은 공백 분석과 같다. */
	public RequirementStatsResponse stats(long jobRoleId) {
		String jobRoleName = jobRoleName(jobRoleId);
		Map<Long, Tally> tallies = new LinkedHashMap<>();
		Set<Long> postings = new HashSet<>();
		tally(jobRoleId, tallies, postings);
		List<RequirementStatsResponse.Item> items = new ArrayList<>();
		tallies.forEach((competencyId, tally) -> items.add(new RequirementStatsResponse.Item(competencyId, tally.name,
				tally.postings.size(), percent(tally.postings.size(), postings.size()))));
		items.sort(Comparator.comparingInt(RequirementStatsResponse.Item::postingCount).reversed()
				.thenComparingLong(RequirementStatsResponse.Item::competencyId));
		return new RequirementStatsResponse(jobRoleId, jobRoleName, postings.size(), items);
	}

	private String jobRoleName(long jobRoleId) {
		return mapper.findJobRoleName(jobRoleId)
				.orElseThrow(() -> ApiException.notFound("JOB_ROLE_NOT_FOUND", "직무를 찾을 수 없어요."));
	}

	private void tally(long jobRoleId, Map<Long, Tally> tallies, Set<Long> postings) {
		for (RequirementRow row : mapper.findRequirements(jobRoleId)) {
			postings.add(row.postingId());
			tallies.computeIfAbsent(row.competencyId(), id -> new Tally(row.competencyName()))
					.add(row.postingId(), REQUIRED.equals(row.requirementType()));
		}
	}

	static double percent(int part, int whole) {
		if (whole == 0) {
			return 0.0;
		}
		return BigDecimal.valueOf(part * 100L).divide(BigDecimal.valueOf(whole), 1, RoundingMode.HALF_UP)
				.doubleValue();
	}

	private static final class Tally {

		final String name;

		final Set<Long> postings = new HashSet<>();

		final Set<Long> requiredPostings = new HashSet<>();

		Tally(String name) {
			this.name = name;
		}

		void add(long postingId, boolean required) {
			postings.add(postingId);
			if (required) {
				requiredPostings.add(postingId);
			}
		}

	}

}
