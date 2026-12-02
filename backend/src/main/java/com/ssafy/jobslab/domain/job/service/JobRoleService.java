package com.ssafy.jobslab.domain.job.service;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.job.dto.BaselineItemRow;
import com.ssafy.jobslab.domain.job.dto.BaselineResponse;
import com.ssafy.jobslab.domain.job.dto.CompetencyResponse;
import com.ssafy.jobslab.domain.job.dto.JobRoleDetailResponse;
import com.ssafy.jobslab.domain.job.dto.JobRoleRow;
import com.ssafy.jobslab.domain.job.dto.JobRoleSummaryResponse;
import com.ssafy.jobslab.domain.job.dto.RoleCompetencyRow;
import com.ssafy.jobslab.domain.job.mapper.JobRoleMapper;
import com.ssafy.jobslab.global.error.ApiException;

@Service
@Transactional(readOnly = true)
public class JobRoleService {

	/**
	 * 기준선 항목의 능력단위가 내 경험에 태그된 역량의 능력단위와 같으면 MY_RECORD, 아니면 UNCONFIRMED.
	 * 기준선 27항목 중 13개(네트워크 프로그래밍 구현 등)는 역량 사전 25개에 없는 단위라 늘 UNCONFIRMED 다
	 * (2026-12-02 결정: 사람이 지은 연결표는 만들지 않는다).
	 */
	static final String STATUS_MY_RECORD = "MY_RECORD";
	static final String STATUS_UNCONFIRMED = "UNCONFIRMED";

	private final JobRoleMapper mapper;

	public JobRoleService(JobRoleMapper mapper) {
		this.mapper = mapper;
	}

	public List<JobRoleSummaryResponse> getJobRoles(String keyword) {
		Map<Long, List<String>> names = mapper.findRoleCompetencyNames().stream()
				.collect(Collectors.groupingBy(RoleCompetencyRow::jobRoleId,
						Collectors.mapping(RoleCompetencyRow::displayName, Collectors.toList())));
		return mapper.findJobRoles(normalize(keyword)).stream()
				.map(r -> new JobRoleSummaryResponse(r.id(), r.name(), r.baselineType(), r.description(),
						names.getOrDefault(r.id(), List.of())))
				.toList();
	}

	public JobRoleDetailResponse getJobRole(long id) {
		JobRoleRow role = findJobRole(id);
		List<BaselineItemRow> baseline = mapper.findBaseline(id);
		List<String> exampleTasks = baseline.stream().map(BaselineItemRow::unitName).distinct().toList();
		List<JobRoleDetailResponse.Source> sources = List.copyOf(baseline.stream()
				.map(b -> new JobRoleDetailResponse.Source(b.source(), b.baseDate()))
				.collect(Collectors.toCollection(LinkedHashSet::new)));
		return new JobRoleDetailResponse(role.id(), role.name(), role.baselineType(), role.description(),
				mapper.findCompetencies(id, null), exampleTasks, mapper.findCareerNet(id).orElse(null), sources);
	}

	public BaselineResponse getBaseline(long jobRoleId, long userId) {
		JobRoleRow role = findJobRole(jobRoleId);
		Set<String> recorded = mapper.findRecordedUnitNames(userId).stream().map(JobRoleService::unitKey)
				.collect(Collectors.toSet());
		List<BaselineResponse.Item> items = mapper.findBaseline(jobRoleId).stream()
				.map(b -> new BaselineResponse.Item(b.id(), b.occupationName(), b.unitName(), b.elementName(),
						b.baselineType(), b.source(), b.baseDate(),
						recorded.contains(unitKey(b.unitName())) ? STATUS_MY_RECORD : STATUS_UNCONFIRMED))
				.toList();
		return new BaselineResponse(role.id(), role.baselineType(), items);
	}

	public List<CompetencyResponse> getCompetencies(Long jobRoleId, String keyword) {
		return mapper.findCompetencies(jobRoleId, normalize(keyword));
	}

	private JobRoleRow findJobRole(long id) {
		return mapper.findJobRole(id)
				.orElseThrow(() -> ApiException.notFound("JOB_ROLE_NOT_FOUND", "직무를 찾을 수 없어요."));
	}

	/** 능력단위 이름 비교용: 공백 차이("SQL활용"·"SQL 활용")는 같은 단위로 본다. */
	static String unitKey(String unitName) {
		return unitName == null ? "" : unitName.replaceAll("\\s+", "");
	}

	/** 빈 검색어는 조건 없음으로 본다. LIKE 의 %, _ 는 글자 그대로 찾도록 이스케이프한다. */
	private static String normalize(String keyword) {
		if (keyword == null || keyword.isBlank()) {
			return null;
		}
		return keyword.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
	}

}
