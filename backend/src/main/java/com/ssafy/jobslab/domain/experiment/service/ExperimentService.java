package com.ssafy.jobslab.domain.experiment.service;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Set;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.JobResponse;
import com.ssafy.jobslab.domain.ai.service.AiJobService;
import com.ssafy.jobslab.domain.analysis.dto.AnalysisResponse;
import com.ssafy.jobslab.domain.analysis.service.AnalysisService;
import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;
import com.ssafy.jobslab.domain.experiment.dto.ExperimentDtos.AcceptRequest;
import com.ssafy.jobslab.domain.experiment.dto.ExperimentDtos.CreateRequest;
import com.ssafy.jobslab.domain.experiment.dto.ExperimentDtos.ExperimentInsert;
import com.ssafy.jobslab.domain.experiment.dto.ExperimentDtos.ExperimentResponse;
import com.ssafy.jobslab.domain.experiment.dto.ExperimentDtos.ExperimentRow;
import com.ssafy.jobslab.domain.experiment.dto.ExperimentDtos.ProposalListResponse;
import com.ssafy.jobslab.domain.experiment.dto.ExperimentDtos.ProposalResponse;
import com.ssafy.jobslab.domain.experiment.dto.ExperimentDtos.ProposalRow;
import com.ssafy.jobslab.domain.experiment.dto.ExperimentDtos.Retrospective;
import com.ssafy.jobslab.domain.experiment.dto.ExperimentDtos.RetrospectiveRequest;
import com.ssafy.jobslab.domain.experiment.dto.ExperimentDtos.StatusRequest;
import com.ssafy.jobslab.domain.experiment.dto.ExperimentDtos.UpdateRequest;
import com.ssafy.jobslab.domain.experiment.mapper.ExperimentMapper;
import com.ssafy.jobslab.global.dto.PageResponse;
import com.ssafy.jobslab.global.error.ApiException;

import tools.jackson.databind.JsonNode;

/**
 * API 명세 2.7 실험 (JL08). AI 제안 조회·수락, 직접 작성, 목록·상세·수정·삭제.
 * 상태 전이와 회고 저장은 W2-02(JL09)에서 붙인다. 모든 조회·변경은 본인 것만 되고, 남의 것은 404 다.
 */
@Service
public class ExperimentService {

	static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	static final int MAX_PAGE_SIZE = 50;
	static final Set<String> STATUSES = Set.of("PLANNED", "IN_PROGRESS", "COMPLETED", "STOPPED");

	private final ExperimentMapper experimentMapper;
	private final AiJobService aiJobService;
	private final AnalysisService analysisService;
	private final AnalysisInputLock inputLock;

	public ExperimentService(ExperimentMapper experimentMapper, AiJobService aiJobService,
			AnalysisService analysisService, AnalysisInputLock inputLock) {
		this.experimentMapper = experimentMapper;
		this.aiJobService = aiJobService;
		this.analysisService = analysisService;
		this.inputLock = inputLock;
	}

	public ProposalListResponse listProposals(long userId, long aiJobId) {
		JsonNode result = requireProposals(userId, aiJobId);
		JsonNode bodies = result.get("proposals");
		List<ProposalResponse> content = new ArrayList<>();
		List<ProposalRow> rows = experimentMapper.findProposalsByJob(aiJobId);
		for (int i = 0; i < rows.size(); i++) {
			ProposalRow r = rows.get(i);
			JsonNode body = bodies != null && i < bodies.size() ? bodies.get(i) : null;
			content.add(new ProposalResponse(r.id(), r.aiJobId(), r.jobRoleId(), r.jobRoleName(), r.task(),
					body == null || !body.hasNonNull("reason") ? null : body.get("reason").asString(), r.budgetMinutes(), r.expectedOutput(),
					r.criterion(), r.retroQuestion(), body == null ? null : body.get("evidence"), r.experimentId()));
		}
		return new ProposalListResponse(content, result.path("availableMinutes").asInt());
	}

	/**
	 * 제안을 (고쳐서) 수락해 PLANNED 실험을 만든다. 한 제안에서는 실험이 하나만 생긴다
	 * (experiment.proposal_id UNIQUE). 이미 수락했으면 그 실험을 그대로 준다.
	 */
	@Transactional
	public ExperimentResponse accept(long userId, long proposalId, AcceptRequest request, String idempotencyKey) {
		inputLock.lock(userId);
		if (idempotencyKey != null && (idempotencyKey.isBlank() || idempotencyKey.length() > 200)) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_IDEMPOTENCY_KEY",
					"Idempotency-Key 는 1~200자여야 해요.");
		}
		ProposalRow proposal = experimentMapper.findProposal(proposalId).filter(p -> p.userId() == userId)
				.orElseThrow(() -> ApiException.notFound("PROPOSAL_NOT_FOUND", "제안을 찾을 수 없어요."));
		if (proposal.experimentId() != null) {
			return get(userId, proposal.experimentId());
		}
		requireProposals(userId, proposal.aiJobId()); // 근거가 지워진 분석의 제안은 수락하지 않는다
		AcceptRequest edits = request == null ? new AcceptRequest(null, null, null, null) : request;
		ExperimentInsert insert = new ExperimentInsert(userId, proposal.id(), proposal.jobRoleId(),
				pick(edits.task(), proposal.task()),
				edits.budgetMinutes() != null ? edits.budgetMinutes() : proposal.budgetMinutes(),
				blankToNull(pick(edits.expectedOutput(), proposal.expectedOutput())),
				blankToNull(pick(edits.criterion(), proposal.criterion())));
		try {
			experimentMapper.insertExperiment(insert);
		} catch (DuplicateKeyException e) { // 같은 제안 수락이 동시에 들어옴
			return get(userId, experimentMapper.findExperimentIdByProposal(proposalId).orElseThrow());
		}
		return get(userId, insert.getId());
	}

	@Transactional
	public ExperimentResponse create(long userId, CreateRequest request) {
		inputLock.lock(userId);
		if (!experimentMapper.existsJobRole(request.jobRoleId())) {
			throw ApiException.notFound("JOB_ROLE_NOT_FOUND", "직무를 찾을 수 없어요.");
		}
		ExperimentInsert insert = new ExperimentInsert(userId, null, request.jobRoleId(), request.task().strip(),
				request.budgetMinutes(), blankToNull(request.expectedOutput()), blankToNull(request.criterion()));
		experimentMapper.insertExperiment(insert);
		return get(userId, insert.getId());
	}

	public PageResponse<ExperimentResponse> list(long userId, String status, int page, int size) {
		if (page < 0 || size < 1 || size > MAX_PAGE_SIZE) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PAGE",
					"page 는 0 이상, size 는 1~" + MAX_PAGE_SIZE + " 사이로 주세요.");
		}
		String filter = status == null || status.isBlank() ? null : status;
		if (filter != null && !STATUSES.contains(filter)) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_STATUS",
					"status 는 PLANNED·IN_PROGRESS·COMPLETED·STOPPED 중 하나예요.");
		}
		List<ExperimentResponse> content = experimentMapper.findExperiments(userId, filter, page * size, size)
				.stream().map(ExperimentService::toResponse).toList();
		return new PageResponse<>(content, page, size, experimentMapper.countExperiments(userId, filter));
	}

	public ExperimentResponse get(long userId, long id) {
		return toResponse(findOwned(userId, id));
	}

	/** 시작 전(PLANNED) 계획만 고친다. 시작한 뒤에는 회고가 처음 계획과 비교할 수 있게 고정한다. */
	@Transactional
	public ExperimentResponse update(long userId, long id, UpdateRequest request) {
		inputLock.lock(userId);
		ExperimentRow row = findOwned(userId, id);
		if (!"PLANNED".equals(row.status())) {
			throw new ApiException(HttpStatus.CONFLICT, "EXPERIMENT_NOT_EDITABLE", "시작하기 전의 계획만 고칠 수 있어요.");
		}
		int updated = experimentMapper.updatePlan(id, pick(request.task(), row.task()),
				request.budgetMinutes() != null ? request.budgetMinutes() : row.budgetMinutes(),
				request.expectedOutput() != null ? blankToNull(request.expectedOutput()) : row.expectedOutput(),
				request.criterion() != null ? blankToNull(request.criterion()) : row.criterion());
		if (updated == 0) { // 읽은 뒤 다른 요청이 먼저 시작함
			throw new ApiException(HttpStatus.CONFLICT, "EXPERIMENT_NOT_EDITABLE", "시작하기 전의 계획만 고칠 수 있어요.");
		}
		return get(userId, id);
	}

	/**
	 * 시작(PLANNED → IN_PROGRESS)·중단(IN_PROGRESS → STOPPED) (JL09). 시작할 때 그 시점 기록으로 분석을 새로 만들어
	 * beforeSnapshotId 로 둔다. 완료는 회고 저장이 한다. 이미 그 상태면 그대로 200 (두 번 누름).
	 */
	@Transactional
	public ExperimentResponse changeStatus(long userId, long id, StatusRequest request) {
		inputLock.lock(userId);
		String target = request.status();
		if (!STATUSES.contains(target)) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_STATUS",
					"status 는 PLANNED·IN_PROGRESS·COMPLETED·STOPPED 중 하나예요.");
		}
		if ("COMPLETED".equals(target)) {
			throw new ApiException(HttpStatus.CONFLICT, "RETROSPECTIVE_REQUIRED",
					"완료하려면 회고를 저장해 주세요 (PUT /api/experiments/{id}/retrospective).");
		}
		ExperimentRow row = findOwned(userId, id);
		if (target.equals(row.status())) {
			return toResponse(row);
		}
		int changed = switch (target) {
			case "IN_PROGRESS" -> "PLANNED".equals(row.status())
					? experimentMapper.start(id, analysisService.createUntilToday(userId, null)) : 0;
			case "STOPPED" -> "IN_PROGRESS".equals(row.status())
					? experimentMapper.stop(id, blankToNull(request.stopReason())) : 0;
			default -> 0; // PLANNED 로 되돌리기는 없다
		};
		if (changed == 0) { // 지금 상태에서 갈 수 없거나, 읽은 뒤 다른 요청이 먼저 바꿈 → 만든 분석도 되돌린다
			throw invalidTransition(row.status(), target);
		}
		return get(userId, id);
	}

	/**
	 * 회고를 저장하고 실험을 완료한다 (IN_PROGRESS → COMPLETED). 같은 트랜잭션에서 재분석을 만들어 afterSnapshotId 로 둔다.
	 * 기간은 시작 때 분석의 시작일 ~ 오늘. 이미 완료됐고 같은 회고면 그대로 200 (재시도), 다르면 409.
	 */
	@Transactional
	public ExperimentResponse saveRetrospective(long userId, long id, RetrospectiveRequest request) {
		inputLock.lock(userId);
		ExperimentRow row = findOwned(userId, id);
		String actual = request.actual().strip();
		List<String> links = request.links();
		String difficulty = blankToNull(request.difficulty());
		if (experimentMapper.complete(id) == 0) {
			ExperimentRow now = findOwned(userId, id); // 동시 저장이면 앞 요청의 커밋 뒤 상태
			if ("COMPLETED".equals(now.status()) && actual.equals(now.actual())
					&& links.equals(linksOf(now)) && Objects.equals(difficulty, now.difficulty())
					&& Objects.equals(request.retryIntent(), now.retryIntent())) {
				return toResponse(now);
			}
			throw new ApiException(HttpStatus.CONFLICT, "EXPERIMENT_NOT_IN_PROGRESS",
					"진행 중인 실험만 회고를 저장하고 완료할 수 있어요.");
		}
		// output_link 에는 첫 링크를 계속 적는다(AI 회고 코칭·되돌리기가 이 칸을 읽는다). 전체 목록은 output_links.
		experimentMapper.insertRetrospective(id, actual, links.isEmpty() ? null : links.get(0), RetroLinks.toJson(links),
				difficulty, request.retryIntent());
		LocalDate from = row.beforeSnapshotId() == null ? null
				: analysisService.getAnalysis(userId, row.beforeSnapshotId()).periodStart();
		experimentMapper.setAfterSnapshot(id, analysisService.createUntilToday(userId, from));
		return get(userId, id);
	}

	/**
	 * 완료한 실험의 '후' 분석을 지금 기준으로 다시 만든다. 회고는 점수에 쓰이지 않아서, 완료한 뒤에 기록한 경험·체크아웃을
	 * 전후 비교에 넣으려면 '후' 분석을 다시 만들어야 한다. 기간은 회고 때와 같이 시작 때 분석의 시작일 ~ 오늘이고,
	 * beforeSnapshotId 와 회고는 건드리지 않는다. 지금 '후' 분석이 이미 오늘 기준이고 CURRENT 면 새로 만들지 않는다 (두 번 누름).
	 */
	@Transactional
	public ExperimentResponse rebuildAfterSnapshot(long userId, long id) {
		inputLock.lock(userId);
		ExperimentRow row = findOwned(userId, id);
		if (!"COMPLETED".equals(row.status())) {
			throw new ApiException(HttpStatus.CONFLICT, "EXPERIMENT_NOT_COMPLETED",
					"완료한 실험만 '후' 분석을 다시 만들 수 있어요.");
		}
		if (row.afterSnapshotId() != null) {
			AnalysisResponse current = analysisService.getAnalysis(userId, row.afterSnapshotId());
			if ("CURRENT".equals(current.status()) && LocalDate.now(SEOUL).equals(current.periodEnd())) {
				return toResponse(row);
			}
		}
		LocalDate from = row.beforeSnapshotId() == null ? null
				: analysisService.getAnalysis(userId, row.beforeSnapshotId()).periodStart();
		experimentMapper.setAfterSnapshot(id, analysisService.createUntilToday(userId, from));
		return get(userId, id);
	}

	private static ApiException invalidTransition(String from, String to) {
		return new ApiException(HttpStatus.CONFLICT, "INVALID_STATUS_TRANSITION",
				from + " 에서 " + to + " 로 바꿀 수 없어요. 새로고침해 주세요.");
	}

	/** 회고도 함께 지운다. 게시글에 연결된 실험은 글이 남아 있어 지우지 않는다(409). */
	@Transactional
	public void delete(long userId, long id) {
		inputLock.lock(userId);
		findOwned(userId, id);
		if (experimentMapper.countPostsByExperiment(id) > 0) {
			throw new ApiException(HttpStatus.CONFLICT, "EXPERIMENT_REFERENCED",
					"게시글에 연결된 실험이라 지울 수 없어요. 글에서 연결을 먼저 빼 주세요.");
		}
		experimentMapper.deleteRetrospective(id);
		experimentMapper.deleteExperiment(id);
	}

	/**
	 * 제안을 보여 줘도 되는 EXPERIMENT 작업의 결과 본문. 근거가 지워진 분석이면 AiJobService 가
	 * FAILED·ANALYSIS_* 로 숨기므로 그 코드로 409 를 준다.
	 */
	private JsonNode requireProposals(long userId, long aiJobId) {
		JobResponse job = aiJobService.get(userId, aiJobId); // 없거나 남의 것이면 404 AI_JOB_NOT_FOUND
		if (!"EXPERIMENT".equals(job.feature())) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "NOT_EXPERIMENT_JOB", "실험 제안 작업이 아니에요.");
		}
		if (job.error() != null && job.error().code().startsWith("ANALYSIS_")) {
			throw new ApiException(HttpStatus.CONFLICT, job.error().code(), job.error().message());
		}
		if (!"SUCCEEDED".equals(job.status()) || job.result() == null) {
			throw new ApiException(HttpStatus.CONFLICT, "AI_JOB_NOT_SUCCEEDED", "제안이 아직 준비되지 않았어요.");
		}
		return job.result();
	}

	private ExperimentRow findOwned(long userId, long id) {
		return experimentMapper.findExperiment(id).filter(e -> e.ownerId() == userId)
				.orElseThrow(() -> ApiException.notFound("EXPERIMENT_NOT_FOUND", "실험을 찾을 수 없어요."));
	}

	static ExperimentResponse toResponse(ExperimentRow r) {
		List<String> links = linksOf(r);
		Retrospective retro = r.retroId() == null ? null
				: new Retrospective(r.actual(), links.isEmpty() ? null : links.get(0), links, r.difficulty(),
						r.retryIntent(), r.retroCreatedAt());
		return new ExperimentResponse(r.id(), r.jobRoleId(), r.jobRoleName(), r.proposalId(), r.task(),
				r.budgetMinutes(), r.expectedOutput(), r.criterion(), r.status(), r.stopReason(), r.beforeSnapshotId(),
				r.afterSnapshotId(), retro, r.createdAt(), r.updatedAt());
	}

	private static List<String> linksOf(ExperimentRow r) {
		return RetroLinks.read(r.outputLinks(), r.outputLink());
	}

	private static String pick(String edited, String original) {
		return edited != null ? edited.strip() : original;
	}

	private static String blankToNull(String s) {
		return s == null || s.isBlank() ? null : s.strip();
	}

}
