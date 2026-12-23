package com.ssafy.jobslab.domain.ai.service;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

import org.springframework.core.task.TaskExecutor;
import org.springframework.core.task.TaskRejectedException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.AssistantHistoryItem;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.AssistantHistoryResponse;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.AssistantHistoryRow;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.CoverQuestion;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.CreateRequest;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.Error;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.ExtractPostingRow;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.JobInsert;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.JobResponse;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.JobRow;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.QuotaResponse;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.RetroExperimentRow;
import com.ssafy.jobslab.domain.ai.mapper.AiJobMapper;
import com.ssafy.jobslab.domain.analysis.dto.AnalysisResponse;
import com.ssafy.jobslab.domain.analysis.service.AnalysisService;
import com.ssafy.jobslab.domain.auth.google.GoogleAccountMapper;
import com.ssafy.jobslab.global.client.ai.AiProperties;
import com.ssafy.jobslab.global.error.ApiException;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * API 명세 2.6 AI 작업. 요청을 ai_job 에 PENDING 으로 저장하고 바로 202 를 준 뒤, 전용 스레드에서 실행한다.
 * <p>
 * 하루 한도 확인과 INSERT 만 짧은 트랜잭션으로 묶고(사용자 행 잠금), 실행기에는 커밋한 뒤 넘긴다.
 * 커밋 전에 넘기면 다른 스레드(실행기)가 그 행을 못 본다.
 */
@Service
public class AiJobService {

	static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

	/**
	 * 하루 한도에서 빼는 실패 코드(서버·AI 연결 오류). 사용자 책임이 아니고 토큰을 거의 쓰지 않는다.
	 * AI_INVALID_OUTPUT 은 AI 가 실제로 답해 토큰을 썼으므로 뺄 수 없다(빼면 비용이 한도 없이 나간다).
	 * 그 밖의 실패(분석·공고·경험이 지워짐 등)는 사용자 데이터 때문이라 센다.
	 * SQL 은 AiJobMapper.xml 의 countJobsSince.
	 */
	static final List<String> QUOTA_EXEMPT_ERROR_CODES = List.of("AI_UNAVAILABLE", "AI_NOT_CONFIGURED", "AI_BUSY",
			AiJobRecovery.ERROR_CODE, "AI_JOB_FAILED", "ASSISTANT_NOT_READY");
	static final int MAX_KEY_LENGTH = 200;
	/** 챌린지 이미지 시안. 결과를 저장하지 않고 요청 스레드에서 끝내서 실행기·재시도·알림의 대상이 아니다. */
	public static final String CHALLENGE_IMAGE = "CHALLENGE_IMAGE";
	/** 이보다 오래 RUNNING 인 시안 작업은 끝을 기록하지 못한 것으로 보고 새 요청을 막지 않는다. */
	private static final int INLINE_STALE_SECONDS = 120;
	private static final int MAX_ASSISTANT_HISTORY_SIZE = 20;

	private final AiJobMapper aiJobMapper;
	private final AnalysisService analysisService;
	private final AiJobRunner runner;
	private final PostingHelperPrompt postingHelperPrompt;
	private final SkillTagPrompt skillTagPrompt;
	private final CoverContext coverContext;
	private final JobCompareContext jobCompareContext;
	private final AssistantPrompt assistantPrompt;
	private final TaskExecutor executor;
	private final AiProperties properties;
	private final GoogleAccountMapper googleAccounts;
	private final ObjectMapper objectMapper;
	private final TransactionTemplate transaction;
	/**
	 * 추출 전용. MySQL 기본 REPEATABLE READ 에서는 없는 키·빈 posting_id 범위를 FOR UPDATE 로 읽으면 간격(gap)까지 잠가서
	 * 다른 공고의 추출 두 건이 서로의 INSERT 를 막아 교착(1213)에 빠진다. READ COMMITTED 는 검색에 간격 잠금을 걸지 않는다.
	 * 같은 공고는 lockPosting 행 잠금이, 같은 키는 idempotency_key 유일 인덱스가 계속 막아 준다.
	 */
	private final TransactionTemplate extractTransaction;

	public AiJobService(AiJobMapper aiJobMapper, AnalysisService analysisService, AiJobRunner runner,
			PostingHelperPrompt postingHelperPrompt, SkillTagPrompt skillTagPrompt, CoverContext coverContext, JobCompareContext jobCompareContext,
			AssistantPrompt assistantPrompt,
			@Qualifier("aiJobExecutor") TaskExecutor executor, AiProperties properties, ObjectMapper objectMapper,
			PlatformTransactionManager transactionManager, GoogleAccountMapper googleAccounts) {
		this.googleAccounts = googleAccounts;
		this.aiJobMapper = aiJobMapper;
		this.analysisService = analysisService;
		this.runner = runner;
		this.postingHelperPrompt = postingHelperPrompt;
		this.skillTagPrompt = skillTagPrompt;
		this.coverContext = coverContext;
		this.jobCompareContext = jobCompareContext;
		this.assistantPrompt = assistantPrompt;
		this.executor = executor;
		this.properties = properties;
		this.objectMapper = objectMapper;
		this.transaction = new TransactionTemplate(transactionManager);
		this.extractTransaction = new TransactionTemplate(transactionManager);
		this.extractTransaction.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
	}

	public JobResponse create(long userId, CreateRequest request, String idempotencyKey) {
		if ("ASSISTANT".equals(request.feature())) {
			return createAssistant(userId, request.question(), request.contextAfterId(), idempotencyKey);
		}
		boolean experiment = "EXPERIMENT".equals(request.feature());
		if ("RETRO".equals(request.feature())) {
			return createRetro(userId, request.experimentId(), idempotencyKey);
		}
		if ("POSTING_HELPER".equals(request.feature())) {
			return createPostingHelper(userId, request.postingId(), idempotencyKey);
		}
		if ("COVER_DRAFT".equals(request.feature()) || "COVER_REVIEW".equals(request.feature())
				|| "COVER_REWRITE".equals(request.feature())) {
			return createCover(userId, request, idempotencyKey);
		}
		if ("SKILL_TAG".equals(request.feature())) {
			if (request.experienceId() == null && request.experienceText() != null) {
				return createSkillTagFromText(userId, request, idempotencyKey);
			}
			return createSkillTag(userId, request.experienceId(), idempotencyKey);
		}
		if ("JOB_COMPARE".equals(request.feature())) {
			return createJobCompare(userId, request.jobRoleIds(), idempotencyKey);
		}
		if (!experiment && !"BRIEFING".equals(request.feature())) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "UNSUPPORTED_FEATURE",
					"BRIEFING·EXPERIMENT·RETRO·POSTING_HELPER·COVER_DRAFT·COVER_REVIEW·COVER_REWRITE·SKILL_TAG·JOB_COMPARE 만 요청할 수 있어요.");
		}
		if (!experiment && request.snapshotId() == null) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "SNAPSHOT_REQUIRED", "기준이 될 분석(snapshotId)을 골라 주세요.");
		}
		if (experiment && request.jobRoleId() == null) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "JOB_ROLE_REQUIRED", "실험할 직무(jobRoleId)를 골라 주세요.");
		}
		// 브리핑은 직무를 받지 않는다. 같은 키 재요청 비교가 어긋나지 않게 버린다.
		Long jobRoleId = experiment ? request.jobRoleId() : null;
		String storedKey = storedKey(userId, idempotencyKey);
		JobRow existing = aiJobMapper.findJobByKey(storedKey).orElse(null);
		if (existing != null) {
			return replay(userId, existing, request);
		}

		// 실험 제안은 분석을 고르지 않으면 최신 분석을 쓴다 (화면 S-12는 직무만 고른다). 분석이 없으면 404 ANALYSIS_NOT_FOUND.
		AnalysisResponse analysis = request.snapshotId() == null ? analysisService.getLatest(userId)
				: analysisService.getAnalysis(userId, request.snapshotId()); // 없거나 남의 것이면 404
		if ("INVALIDATED".equals(analysis.status())) {
			throw new ApiException(HttpStatus.CONFLICT, "ANALYSIS_INVALIDATED",
					"근거 기록이 지워진 분석이에요. 분석을 다시 실행한 뒤 요청해 주세요.");
		}
		if (experiment && analysis.scores().stream().noneMatch(s -> s.jobRoleId() == jobRoleId)) {
			throw ApiException.notFound("JOB_ROLE_NOT_FOUND", "이 분석에 없는 직무예요.");
		}
		JobInsert insert = new JobInsert(userId, analysis.id(), jobRoleId, request.feature(), storedKey,
				experiment ? ExperimentPrompt.VERSION : BriefingPrompt.VERSION, properties.model());
		try {
			transaction.executeWithoutResult(status -> insertWithinDailyLimit(userId, insert));
		} catch (DuplicateKeyException e) { // 같은 키 요청이 동시에 들어옴
			return replay(userId, aiJobMapper.findJobByKey(storedKey).orElseThrow(), request);
		}
		submit(insert.getId());
		return get(userId, insert.getId());
	}

	/**
	 * 회고 코칭 (F1317, S-15). 회고를 저장해 완료한 내 실험만 받는다.
	 * 회고 때 만든 재분석(afterSnapshotId)과 실험 직무를 저장하고, 실행할 때 그 분석으로 실험을 찾는다. 대상 실험 id 도 experiment_id 에 저장한다(알림에서 회고 화면으로 이동용).
	 */
	private JobResponse createRetro(long userId, Long experimentId, String idempotencyKey) {
		if (experimentId == null) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "EXPERIMENT_REQUIRED", "코칭받을 실험(experimentId)을 골라 주세요.");
		}
		String storedKey = storedKey(userId, idempotencyKey);
		JobRow existing = aiJobMapper.findJobByKey(storedKey).orElse(null);
		if (existing != null) {
			return replayRetro(userId, existing, experimentId);
		}
		RetroExperimentRow experiment = RetroPrompt.requireCompleted(aiJobMapper, userId, experimentId);
		AnalysisResponse analysis = analysisService.getAnalysis(userId, experiment.afterSnapshotId());
		if ("INVALIDATED".equals(analysis.status())) {
			throw new ApiException(HttpStatus.CONFLICT, "ANALYSIS_INVALIDATED",
					"근거 기록이 지워진 분석이에요. 분석을 다시 실행한 뒤 요청해 주세요.");
		}
		JobInsert insert = new JobInsert(userId, experiment.afterSnapshotId(), experiment.jobRoleId(), "RETRO",
				storedKey, RetroPrompt.VERSION, properties.model()).withExperimentId(experiment.id());
		try {
			transaction.executeWithoutResult(status -> insertWithinDailyLimit(userId, insert));
		} catch (DuplicateKeyException e) {
			return replayRetro(userId, aiJobMapper.findJobByKey(storedKey).orElseThrow(), experimentId);
		}
		submit(insert.getId());
		return get(userId, insert.getId());
	}

	private JobResponse replayRetro(long userId, JobRow existing, long experimentId) {
		Long afterSnapshotId = aiJobMapper.findRetroExperiment(userId, experimentId, null)
				.map(RetroExperimentRow::afterSnapshotId).orElse(null);
		if (!"RETRO".equals(existing.feature()) || afterSnapshotId == null
				|| !Objects.equals(existing.snapshotId(), afterSnapshotId)) {
			throw new ApiException(HttpStatus.CONFLICT, "IDEMPOTENCY_KEY_REUSED", "같은 요청 키를 다른 요청에 쓸 수 없어요.");
		}
		return get(userId, existing.id());
	}

	/**
	 * S-20 AI 공고 도우미 (C3 예상 면접 질문 + C4 한 줄 요약·공백 역량 문장을 한 번 호출로). 회원 본인 경험만 쓰고 하루 한도에 센다.
	 * 평가용(EVAL) 공고는 추출과 같은 설정(app.ai.allow-eval-extract)을 켜기 전까지 409 EVAL_POSTING_LOCKED.
	 * 같은 Idempotency-Key 를 같은 공고에 다시 쓰면 처음 작업을, 다른 공고에 쓰면 409 를 준다.
	 */
	private JobResponse createPostingHelper(long userId, Long postingId, String idempotencyKey) {
		if (postingId == null) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "POSTING_REQUIRED", "도우미를 쓸 공고(postingId)를 골라 주세요.");
		}
		String storedKey = storedKey(userId, idempotencyKey);
		JobRow existing = aiJobMapper.findJobByKey(storedKey).orElse(null);
		if (existing != null) {
			return replayPostingHelper(userId, existing, postingId);
		}
		postingHelperPrompt.requireUsable(postingId);
		JobInsert insert = new JobInsert(userId, null, null, "POSTING_HELPER", storedKey, PostingHelperPrompt.VERSION,
				properties.helperModel()).withPostingId(postingId);
		try {
			transaction.executeWithoutResult(status -> insertWithinDailyLimit(userId, insert));
		} catch (DuplicateKeyException e) {
			return replayPostingHelper(userId, aiJobMapper.findJobByKey(storedKey).orElseThrow(), postingId);
		}
		submit(insert.getId());
		return get(userId, insert.getId());
	}

	private JobResponse replayPostingHelper(long userId, JobRow existing, long postingId) {
		if (!"POSTING_HELPER".equals(existing.feature()) || !Objects.equals(existing.postingId(), postingId)) {
			throw new ApiException(HttpStatus.CONFLICT, "IDEMPOTENCY_KEY_REUSED", "같은 요청 키를 다른 요청에 쓸 수 없어요.");
		}
		return get(userId, existing.id());
	}

	/**
	 * B1 경험→역량 추천 (SKILL_TAG). 내 경험 한 건의 종류·내용만 모델에 보내고 하루 한도에 센다.
	 * 남의 경험이거나 없으면 404 EXPERIENCE_NOT_FOUND, experienceId 가 없으면 400 EXPERIENCE_REQUIRED.
	 * 같은 Idempotency-Key 를 같은 경험에 다시 쓰면 처음 작업을, 다른 경험에 쓰면 409 를 준다.
	 * 대상 경험은 ai_job.experience_id 에 저장한다. 경험 행을 잠그고 만들어서, 지우는 요청과 엇갈려도 지워진 경험을 가리키는 작업이 남지 않는다.
	 */
	private JobResponse createSkillTag(long userId, Long experienceId, String idempotencyKey) {
		if (experienceId == null) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "EXPERIENCE_REQUIRED", "역량을 추천받을 경험(experienceId)을 골라 주세요.");
		}
		String storedKey = storedKey(userId, idempotencyKey);
		JobRow existing = aiJobMapper.findJobByKey(storedKey).orElse(null);
		if (existing != null) {
			return replaySkillTag(userId, existing, experienceId);
		}
		skillTagPrompt.requireOwned(userId, experienceId);
		JobInsert insert = new JobInsert(userId, null, null, "SKILL_TAG", storedKey, SkillTagPrompt.VERSION,
				properties.model()).withExperienceId(experienceId);
		try {
			transaction.executeWithoutResult(status -> {
				insertWithinDailyLimit(userId, insert);
				if (aiJobMapper.lockOwnedExperience(userId, experienceId) == null) {
					throw ApiException.notFound("EXPERIENCE_NOT_FOUND", "경험 기록을 찾을 수 없어요.");
				}
			});
		} catch (DuplicateKeyException e) {
			return replaySkillTag(userId, aiJobMapper.findJobByKey(storedKey).orElseThrow(), experienceId);
		}
		submit(insert.getId());
		return get(userId, insert.getId());
	}

	/**
	 * B1 저장 전 글로 받는 역량 추천 (SKILL_TAG + experienceText). 경험 행이 없어서 요청의 종류·내용만 모델에 보낸다.
	 * 한도·멱등 키·소유자는 경험 id 로 받는 추천과 같다(하루 한도 1회, 같은 키·같은 입력은 처음 작업). 추천은 skill_tag_suggestion 에 저장하지 않고
	 * 결과(ai_result)로만 준다. 화면이 칩에서 고른 것을 폼 태그로 넣고 기록을 저장할 때 태그가 붙는다.
	 * 빈 글 400 EXPERIENCE_TEXT_REQUIRED, 3000자 초과 400 EXPERIENCE_TEXT_TOO_LONG, 같은 키에 다른 글 409.
	 */
	private JobResponse createSkillTagFromText(long userId, CreateRequest request, String idempotencyKey) {
		SkillTagTextRequests.Input input = SkillTagTextRequests.normalize(request.experienceType(), request.experienceText());
		String payload = SkillTagTextRequests.payload(objectMapper, input);
		String requestHash = SkillTagTextRequests.hash(input);
		String storedKey = storedKey(userId, idempotencyKey);
		JobRow existing = aiJobMapper.findJobByKey(storedKey).orElse(null);
		if (existing != null) {
			return replaySkillTagText(userId, existing, requestHash);
		}
		JobInsert insert = new JobInsert(userId, null, null, "SKILL_TAG", storedKey, SkillTagPrompt.VERSION, properties.model());
		try {
			transaction.executeWithoutResult(status -> {
				insertWithinDailyLimit(userId, insert);
				aiJobMapper.insertResult(insert.getId(), payload, false);
			});
		} catch (DuplicateKeyException e) {
			return replaySkillTagText(userId, aiJobMapper.findJobByKey(storedKey).orElseThrow(), requestHash);
		}
		submit(insert.getId());
		return get(userId, insert.getId());
	}

	private JobResponse replaySkillTagText(long userId, JobRow existing, String requestHash) {
		boolean same = "SKILL_TAG".equals(existing.feature()) && existing.experienceId() == null
				&& aiJobMapper.findResultBody(existing.id())
						.map(b -> requestHash.equals(readBody(objectMapper, b).path("requestHash").asString(null))).orElse(false);
		if (!same) {
			throw new ApiException(HttpStatus.CONFLICT, "IDEMPOTENCY_KEY_REUSED", "같은 요청 키를 다른 요청에 쓸 수 없어요.");
		}
		return get(userId, existing.id());
	}

	private JobResponse replaySkillTag(long userId, JobRow existing, long experienceId) {
		if (!"SKILL_TAG".equals(existing.feature()) || !Objects.equals(existing.experienceId(), experienceId)) {
			throw new ApiException(HttpStatus.CONFLICT, "IDEMPOTENCY_KEY_REUSED", "같은 요청 키를 다른 요청에 쓸 수 없어요.");
		}
		return get(userId, existing.id());
	}

	/**
	 * S-35 공고 맞춤 자소서 초안(COVER_DRAFT, C1), 첨삭(COVER_REVIEW, C2), 보완 답변을 반영한 다시 쓰기(COVER_REWRITE, C3). 회원 본인 경험만 쓰고 하루 한도에 센다.
	 * 문항 수·길이·글자 수 제한을 서버가 검사한다(400). 화면에서 고른 경험 id(experienceIds, 선택)가 오면 그중 내 경험만 쓰고
	 * (목록이 잘못되면 400 COVER_EXPERIENCES_INVALID), 안 오면 최근 경험 15건을 쓴다. 평가용(EVAL) 공고는 409 EVAL_POSTING_LOCKED, 승인된 요구가 없으면
	 * 409 POSTING_REQUIREMENTS_EMPTY, 초안은 경험이 없으면 409 COVER_EXPERIENCE_EMPTY.
	 * 같은 Idempotency-Key 를 같은 공고·같은 입력에 다시 쓰면 처음 작업을, 다른 공고나 다른 입력에 쓰면 409 를 준다.
	 * 입력(문항·사용자의 글)은 ai_job 에 칸이 없어서 만들 때 ai_result(validated=false)에 두고, 성공하면 결과로 덮어쓴다.
	 */
	private JobResponse createCover(long userId, CreateRequest request, String idempotencyKey) {
		String feature = request.feature();
		boolean draft = "COVER_DRAFT".equals(feature);
		boolean rewrite = "COVER_REWRITE".equals(feature);
		Long postingId = request.postingId();
		if (postingId == null) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "POSTING_REQUIRED", "자소서를 쓸 공고(postingId)를 골라 주세요.");
		}
		List<CoverQuestion> questions = rewrite ? CoverRequests.normalizeRewrite(request.questions())
				: CoverRequests.normalize(!draft, request.questions());
		List<Long> experienceIds = CoverRequests.normalizeExperienceIds(request.experienceIds());
		String requestHash = CoverRequests.hash(objectMapper, questions, experienceIds);
		String storedKey = storedKey(userId, idempotencyKey);
		JobRow existing = aiJobMapper.findJobByKey(storedKey).orElse(null);
		if (existing != null) {
			return replayCover(userId, existing, feature, postingId, requestHash);
		}
		coverContext.requireUsablePosting(postingId);
		if (draft) {
			coverContext.requireExperience(userId, experienceIds);
		}
		JobInsert insert = new JobInsert(userId, null, null, feature, storedKey,
				draft ? CoverDraftPrompt.VERSION : rewrite ? CoverRewritePrompt.VERSION : CoverReviewPrompt.VERSION,
				draft ? properties.model() : properties.coverModel()).withPostingId(postingId);
		String payload = CoverRequests.payload(objectMapper, questions, experienceIds);
		try {
			transaction.executeWithoutResult(status -> {
				insertWithinDailyLimit(userId, insert);
				aiJobMapper.insertResult(insert.getId(), payload, false);
			});
		} catch (DuplicateKeyException e) {
			return replayCover(userId, aiJobMapper.findJobByKey(storedKey).orElseThrow(), feature, postingId, requestHash);
		}
		submit(insert.getId());
		return get(userId, insert.getId());
	}

	private JobResponse replayCover(long userId, JobRow existing, String feature, long postingId, String requestHash) {
		String savedHash = aiJobMapper.findResultBody(existing.id()).map(b -> CoverRequests.readRequestHash(objectMapper, b))
				.orElse(null);
		if (!feature.equals(existing.feature()) || !Objects.equals(existing.postingId(), postingId)
				|| !requestHash.equals(savedHash)) {
			throw new ApiException(HttpStatus.CONFLICT, "IDEMPOTENCY_KEY_REUSED", "같은 요청 키를 다른 요청에 쓸 수 없어요.");
		}
		return get(userId, existing.id());
	}

	/**
	 * D4 직무 비교(JOB_COMPARE). 회원만, 하루 한도에 센다. 직무 id 두 개는 작은 쪽이 a 가 되도록 정렬해 같은 쌍은 같은 입력으로 본다.
	 * 서로 다른 직무 두 개가 아니면 400 JOB_COMPARE_INVALID, 없는 직무면 404 JOB_ROLE_NOT_FOUND, 한쪽이라도 근거가 비면 409 JOB_COMPARE_EVIDENCE_EMPTY.
	 * 같은 Idempotency-Key 를 같은 쌍에 다시 쓰면 처음 작업을, 다른 쌍에 쓰면 409 를 준다(순서는 달라도 같은 쌍).
	 * 직무 쌍은 ai_job.job_role_id 에 작은 id 를, 두 id 는 ai_result(validated=false)에 두고(칸을 더하지 않는다) 성공하면 결과로 덮는다.
	 * 실행 때 입력은 그 쌍에서 다시 만든다.
	 */
	private JobResponse createJobCompare(long userId, List<Long> jobRoleIds, String idempotencyKey) {
		String storedKey = storedKey(userId, idempotencyKey);
		JobCompareRequests.Pair pair = JobCompareRequests.normalize(jobRoleIds);
		JobRow existing = aiJobMapper.findJobByKey(storedKey).orElse(null);
		if (existing != null) {
			return replayJobCompare(userId, existing, pair);
		}
		JobCompareContext.Input input = jobCompareContext.build(pair.low(), pair.high()); // 없는 직무면 404
		if (!JobComparePrompt.unusableRoleKeys(input).isEmpty()) { // 근거가 없거나 공고 요구가 없는 직무
			throw new ApiException(HttpStatus.CONFLICT, "JOB_COMPARE_EVIDENCE_EMPTY", "비교할 근거가 없는 직무가 있어요.");
		}
		JobInsert insert = new JobInsert(userId, null, pair.low(), "JOB_COMPARE", storedKey, JobComparePrompt.VERSION,
				properties.model());
		String payload = JobCompareRequests.payload(objectMapper, pair);
		try {
			transaction.executeWithoutResult(status -> {
				insertWithinDailyLimit(userId, insert);
				aiJobMapper.insertResult(insert.getId(), payload, false);
			});
		} catch (DuplicateKeyException e) {
			return replayJobCompare(userId, aiJobMapper.findJobByKey(storedKey).orElseThrow(), pair);
		}
		submit(insert.getId());
		return get(userId, insert.getId());
	}

	private JobResponse replayJobCompare(long userId, JobRow existing, JobCompareRequests.Pair pair) {
		JobCompareRequests.Pair saved = aiJobMapper.findResultBody(existing.id())
				.map(b -> JobCompareRequests.readPair(objectMapper, b)).orElse(null);
		if (!"JOB_COMPARE".equals(existing.feature()) || !pair.equals(saved)) {
			throw new ApiException(HttpStatus.CONFLICT, "IDEMPOTENCY_KEY_REUSED", "같은 요청 키를 다른 요청에 쓸 수 없어요.");
		}
		return get(userId, existing.id());
	}

	/**
	 * 운영자 공고 추출 (JL05, POST /api/admin/postings/{id}/extract). 하루 한도는 세지 않는다.
	 * 같은 Idempotency-Key 를 같은 공고에 다시 쓰면 처음 작업을, 다른 공고에 쓰면 409 를 준다.
	 */
	public JobResponse createExtract(long adminId, long postingId, String idempotencyKey) {
		String storedKey = storedKey(adminId, idempotencyKey);
		JobRow existing = aiJobMapper.findJobByKey(storedKey).orElse(null);
		if (existing != null) {
			return replayExtract(adminId, existing, postingId);
		}
		JobInsert insert = new JobInsert(adminId, null, null, "EXTRACT", storedKey, ExtractPrompt.VERSION,
				properties.model()).withPostingId(postingId);
		try {
			JobRow replay = extractTransaction.execute(status -> {
				// 잠그는 순서는 앱의 다른 곳과 같이 users → 공고다. 거꾸로 잡으면 운영자가 저장해 둔 공고의 일정 갱신과 교착할 수 있다.
				if (aiJobMapper.lockUser(adminId) == null)
					throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "로그인이 필요해요.");
				lockPosting(postingId);
				JobRow sameKey = aiJobMapper.findJobByKeyForUpdate(storedKey).orElse(null);
				if (sameKey != null) return sameKey;
				ensureEvalExtractAllowed(ExtractPrompt.findPosting(aiJobMapper, postingId));
				ensureNoActiveExtract(postingId);
				aiJobMapper.insertJob(insert);
				return null;
			});
			if (replay != null) return replayExtract(adminId, replay, postingId);
		} catch (DuplicateKeyException e) {
			return replayExtract(adminId, aiJobMapper.findJobByKey(storedKey).orElseThrow(), postingId);
		}
		submit(insert.getId());
		return get(adminId, insert.getId());
	}

	private JobResponse replayExtract(long adminId, JobRow existing, long postingId) {
		if (!"EXTRACT".equals(existing.feature()) || !Objects.equals(existing.postingId(), postingId)) {
			throw new ApiException(HttpStatus.CONFLICT, "IDEMPOTENCY_KEY_REUSED", "같은 요청 키를 다른 요청에 쓸 수 없어요.");
		}
		return get(adminId, existing.id());
	}

	/** 키는 DB 전체에서 유일하므로 사용자 id 를 앞에 붙여 다른 사람의 키와 섞이지 않게 한다. */
	private static String storedKey(long userId, String idempotencyKey) {
		if (idempotencyKey != null && (idempotencyKey.isBlank() || idempotencyKey.length() > MAX_KEY_LENGTH)) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_IDEMPOTENCY_KEY",
					"Idempotency-Key 는 1~200자여야 해요.");
		}
		return userId + ":" + (idempotencyKey == null ? "server-" + UUID.randomUUID() : idempotencyKey);
	}

	/**
	 * 요청 스레드에서 바로 끝내는 챌린지 이미지 작업의 자리를 잡는다. 운영자만 쓰는 기능이라 하루 한도에는 걸리지 않는다.
	 * 호출한 쪽은 어떤 결과든 반드시 {@link #finishInline} 을 불러야 한다.
	 */
	public long startChallengeImage(long userId, long jobRoleId, String promptVersion, String model) {
		JobInsert insert = new JobInsert(userId, null, jobRoleId, CHALLENGE_IMAGE, storedKey(userId, null),
				promptVersion, model);
		transaction.executeWithoutResult(status -> {
			lockQuotaOwner(userId);
			if (aiJobMapper.countRunningJobs(userId, CHALLENGE_IMAGE, INLINE_STALE_SECONDS) > 0) {
				throw new ApiException(HttpStatus.CONFLICT, "AI_IMAGE_IN_PROGRESS",
						"이미지를 만드는 중이에요. 끝난 뒤 다시 눌러 주세요.");
			}
			ensureUnderDailyLimit(userId);
			aiJobMapper.insertJob(insert);
			aiJobMapper.changeStatus(insert.getId(), "PENDING", "RUNNING"); // 커밋 전이라 PENDING 은 밖에 보이지 않는다
		});
		return insert.getId();
	}

	/** 호출 기록과 상태를 함께 남긴다. error 가 null 이면 성공. 완료 알림 이벤트는 내지 않는다(화면이 기다린다). */
	public void finishInline(long jobId, Integer tokenUsage, int latencyMs, String error) {
		transaction.executeWithoutResult(status -> {
			aiJobMapper.insertCallLog(jobId, tokenUsage, latencyMs, error);
			aiJobMapper.changeStatus(jobId, "RUNNING", error == null ? "SUCCEEDED" : "FAILED");
		});
	}

	/** 사용자 행을 잠그고 오늘 작업 수를 센 뒤 INSERT 한다. 동시에 온 요청은 앞 요청의 커밋을 기다렸다가 센다. */
	private void insertWithinDailyLimit(long userId, JobInsert insert) {
		lockQuotaOwner(userId);
		ensureUnderDailyLimit(userId);
		aiJobMapper.insertJob(insert);
	}

	/**
	 * 하루 한도를 세기 전에 사용자 행을 잠근다. 트랜잭션의 첫 문장이어야 한다:
	 * MySQL REPEATABLE READ 에서는 첫 일반 SELECT 가 읽기 시점을 정하므로, 잠금을 기다린 뒤에 세야 앞 요청이 커밋한 작업이 보인다.
	 */
	private void lockQuotaOwner(long userId) {
		if (aiJobMapper.lockUser(userId) == null) {
			throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "로그인이 필요해요.");
		}
	}

	/** 오늘 작업 수가 한도에 닿았으면 429 를 준다. 운영자는 한도가 없다. lockQuotaOwner 뒤에 부른다. */
	private void ensureUnderDailyLimit(long userId) {
		if (isUnlimited(userId))
			return;
		long today = countToday(userId);
		if (today >= properties.dailyLimit()) {
			throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "AI_RATE_LIMITED",
					rateLimitMessage(properties.dailyLimit()));
		}
	}

	/**
	 * 오늘 만든 작업이 서버 오류로만 실패해 하루 한도에서 빠져 있으면 true(조건은 countJobsSince 와 같다).
	 * 이런 작업을 다시 시도하면 다시 세게 되므로, 그사이 다른 작업이 자리를 채웠다면 한도를 넘는다 (Codex PR #567).
	 * 상태와 호출 기록은 lockQuotaOwner 뒤에 DB 에서 읽는다(같은 작업을 동시에 다시 시도해도 늦은 쪽은 409 를 받는다).
	 */
	private boolean freedDailySlot(JobRow job) {
		if (job.createdAt() == null || job.createdAt().isBefore(LocalDate.now(SEOUL).atStartOfDay()))
			return false;
		return aiJobMapper.isQuotaExemptFailure(job.id(), QUOTA_EXEMPT_ERROR_CODES);
	}

	/** 오늘(한국 시간 0시부터) 하루 한도에 세는 작업 수. 한도 검사와 남은 횟수 조회가 같은 규칙을 쓰도록 한 곳에 둔다. */
	private long countToday(long userId) {
		return aiJobMapper.countJobsSince(userId, LocalDate.now(SEOUL).atStartOfDay(), QUOTA_EXEMPT_ERROR_CODES);
	}

	/** 오늘 남은 AI 횟수(읽기 전용, AI 를 부르지 않는다). 세는 규칙과 운영자 예외(unlimited)는 한도 검사와 같다. */
	public QuotaResponse quota(long userId) {
		int limit = properties.dailyLimit();
		long used = countToday(userId);
		OffsetDateTime resetsAt = LocalDate.now(SEOUL).plusDays(1).atStartOfDay(SEOUL).toOffsetDateTime();
		return new QuotaResponse(limit, used, Math.max(limit - used, 0), resetsAt, isUnlimited(userId));
	}

	/**
	 * 하루 한도를 받지 않는지: 운영자이거나 설정(AI_UNLIMITED_ACCOUNTS)에 적은 계정. 둘 다 지금 DB 값을 본다.
	 * 인증하지 않은 이메일 모양의 아이디는 목록과 같아도 인정하지 않는다. 구글 가입 회원은 확인된 구글 이메일로 본다.
	 */
	private boolean isUnlimited(long userId) {
		if (aiJobMapper.isAdmin(userId))
			return true;
		if (properties.unlimitedAccounts().isEmpty())
			return false;
		return properties.isUnlimitedAccount(aiJobMapper.findVerifiedLoginId(userId))
				|| googleAccounts.findGoogleEmail(userId).map(properties::isUnlimitedAccount).orElse(false);
	}

	/**
	 * 한도 초과 안내. 모든 기능이 같은 문장을 쓴다. 화면의 AiStatus가 기능별 안내를 따로 보여 주므로 서버는 중복하지 않는다.
	 * 한도는 한국 시간 자정에 새로 시작한다.
	 */
	static String rateLimitMessage(int dailyLimit) {
		return "오늘 AI 요청 한도(" + dailyLimit + "회)를 다 썼어요. 내일 다시 요청할 수 있어요.";
	}

	/**
	 * 코칭이 가리키던 실험이 사라졌는지. '후' 분석을 다시 만들면 실험의 afterSnapshotId 가 바뀌므로
	 * experimentId 가 있으면 그것으로 찾고, 없는 옛 작업만 분석으로 찾는다.
	 */
	private boolean retroExperimentGone(long userId, JobRow job) {
		return (job.experimentId() != null
				? aiJobMapper.findRetroExperiment(userId, job.experimentId(), null)
				: aiJobMapper.findRetroExperiment(userId, null, job.snapshotId())).isEmpty();
	}

	private boolean isTextSkillTag(long id) {
		return aiJobMapper.findResultBody(id).map(b -> SkillTagTextRequests.SOURCE_TEXT.equals(readBody(objectMapper, b).path("source").asString(null)))
				.orElse(false);
	}

	public JobResponse get(long userId, long id) {
		JobRow job = findOwned(userId, id);
		JsonNode result = null;
		Error error = null;
		if ("SUCCEEDED".equals(job.status())) {
			String hidden = hiddenReason(userId, job.snapshotId());
			if (hidden == null && "RETRO".equals(job.feature()) && retroExperimentGone(userId, job)) {
				hidden = "EXPERIMENT_NOT_FOUND"; // 실험(과 회고)을 지운 뒤에는 코칭을 보여 주지 않는다
			}
			if (hidden == null && "SKILL_TAG".equals(job.feature()) && job.experienceId() == null && !isTextSkillTag(id)) {
				hidden = "EXPERIENCE_NOT_FOUND"; // 경험을 지우면 작업 행은 한도 계산용으로 남지만 추천 결과는 보여 주지 않는다
			}
			if (hidden != null) { // 근거가 지워진 뒤에는 저장된 브리핑을 보여 주지 않는다 (F1304)
				return new JobResponse(job.id(), job.feature(), "FAILED", null,
						new Error(hidden, AiJobRunner.ERROR_MESSAGES.get(hidden)), job.updatedAt());
			}
			result = aiJobMapper.findResultBody(id).map(b -> readBody(objectMapper, b)).orElse(null);
		} else if ("FAILED".equals(job.status())) {
			String code = aiJobMapper.findLastError(id).map(e -> e.split(":", 2)[0]).orElse("AI_JOB_FAILED");
			error = new Error(code, AiJobRunner.ERROR_MESSAGES.getOrDefault(code, "AI 작업이 실패했어요."));
		}
		boolean finished = "SUCCEEDED".equals(job.status()) || "FAILED".equals(job.status());
		return new JobResponse(job.id(), job.feature(), job.status(), result, error, finished ? job.updatedAt() : null);
	}

	/**
	 * 내 완료한 챗봇 대화를 최신순으로 돌려준다. AI 를 부르지 않고 하루 한도·운영자 스위치와 상관없다.
	 * 본문을 읽을 수 없는 행은 빼고 준다. hasMore 는 afterId 와 상관없이 "준 것보다 오래된 대화가 있는지"다.
	 */
	public AssistantHistoryResponse assistantHistory(long userId, int size, Long beforeId, Long afterId) {
		if (size < 1 || size > MAX_ASSISTANT_HISTORY_SIZE) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PAGE", "size 는 1~20 이어야 해요.");
		}
		List<AssistantHistoryItem> items = aiJobMapper.findAssistantHistory(userId, beforeId, afterId, size).stream()
				.map(this::historyItem)
				.flatMap(Optional::stream)
				.toList();
		// 준 것이 없으면 요청한 범위의 아래쪽(beforeId 미만, 없으면 afterId 이하)에 대화가 있는지 본다.
		Long olderMaxId = !items.isEmpty() ? Long.valueOf(items.getLast().jobId() - 1)
				: beforeId != null ? Long.valueOf(beforeId - 1) : afterId;
		boolean hasMore = olderMaxId != null && aiJobMapper.existsAssistantHistoryUpTo(userId, olderMaxId);
		return new AssistantHistoryResponse(items, hasMore, aiJobMapper.findLatestAssistantJobId(userId).orElse(null));
	}

	private Optional<AssistantHistoryItem> historyItem(AssistantHistoryRow row) {
		try {
			JsonNode body = readBody(objectMapper, row.body());
			return body.isObject() ? Optional.of(new AssistantHistoryItem(row.id(), body)) : Optional.empty();
		} catch (RuntimeException e) {
			return Optional.empty(); // 한 행이 깨져도 목록은 보여 준다.
		}
	}

	/**
	 * 내 분석의 가장 최근 BRIEFING 작업을 get 과 같은 모양·숨김 규칙으로 돌려준다. 작업이 없으면 비어 있다.
	 * 분석이 없거나 남의 것이면 404. AI 를 부르지 않고 하루 한도도 건드리지 않는다.
	 */
	public Optional<JobResponse> findLatestBriefing(long userId, long snapshotId) {
		analysisService.getAnalysis(userId, snapshotId); // 없거나 남의 것이면 404
		return aiJobMapper.findLatestBriefingJobId(userId, snapshotId).map(id -> get(userId, id));
	}

	/**
	 * FAILED 작업만 다시 실행한다. 이미 한도에 센 작업은 자리를 더 쓰지 않는다.
	 * 서버 오류로 실패해 한도에서 빠진 오늘 작업은 다시 세게 되므로, 새 작업과 같은 사용자 잠금 아래에서 자리를 먼저 확인한다.
	 */
	public JobResponse retry(long userId, long id) {
		JobRow job = findOwned(userId, id);
		if (CHALLENGE_IMAGE.equals(job.feature())) { // 입력과 결과를 저장하지 않아 다시 돌릴 수 없다
			throw new ApiException(HttpStatus.CONFLICT, "AI_JOB_NOT_RETRYABLE", "이미지는 챌린지 등록 화면에서 다시 만들어 주세요.");
		}
		("EXTRACT".equals(job.feature()) ? extractTransaction : transaction).executeWithoutResult(status -> {
			if ("EXTRACT".equals(job.feature()) && job.postingId() != null) {
				lockPosting(job.postingId());
				ensureNoActiveExtract(job.postingId());
				if (!Objects.equals(aiJobMapper.findLatestExtractForUpdate(job.postingId()), id))
					throw new ApiException(HttpStatus.CONFLICT, "EXTRACT_SUPERSEDED", "더 최근 추출이 있어 이전 작업은 다시 실행할 수 없어요.");
				// 잠금 전에(또는 설정을 켰을 때) 실패한 평가용 추출도 다시 돌지 않게 막는다 (Codex PR #103)
				ensureEvalExtractAllowed(ExtractPrompt.findPosting(aiJobMapper, job.postingId()));
			}
			if (!"EXTRACT".equals(job.feature())) { // 공고 추출은 하루 한도에 세지 않는다
				lockQuotaOwner(userId);
				if (freedDailySlot(job))
					ensureUnderDailyLimit(userId);
			}
			if (aiJobMapper.changeStatus(id, "FAILED", "PENDING") == 0)
				throw new ApiException(HttpStatus.CONFLICT, "AI_JOB_NOT_RETRYABLE", "실패한 작업만 다시 시도할 수 있어요.");
		});
		submit(id);
		return get(userId, id);
	}

	/**
	 * 사용자가 중단한 작업을 FAILED(AI_JOB_CANCELLED)로 끝낸다. 완료 이벤트를 발행하지 않아 알림이 생기지 않고, 실행 중이던 답은 저장하지 않는다
	 * (AiJobRunner 가 상태를 보고 버린다). 이미 끝난 작업은 그대로 둔다. 하루 한도에는 그대로 세고, 다시 시도해도 더 세지 않는다.
	 */
	public JobResponse cancel(long userId, long id) {
		if (CHALLENGE_IMAGE.equals(findOwned(userId, id).feature())) {
			return get(userId, id); // 요청 안에서 바로 끝나는 작업이라 멈출 것이 없다
		}
		transaction.executeWithoutResult(status -> {
			if (aiJobMapper.changeStatus(id, "PENDING", "FAILED") + aiJobMapper.changeStatus(id, "RUNNING", "FAILED") > 0)
				aiJobMapper.insertCallLog(id, null, null, AiJobRunner.CANCELLED);
		});
		return get(userId, id);
	}

	private JobResponse createAssistant(long userId, String question, Long contextAfterId, String idempotencyKey) {
		if (!assistantPrompt.isEnabled()) {
			throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "ASSISTANT_NOT_READY", "AI 도우미는 준비 중이에요.");
		}
		String normalized = AssistantPrompt.normalize(question);
		String key = storedKey(userId, idempotencyKey);
		JobRow existing = aiJobMapper.findJobByKey(key).orElse(null);
		if (existing != null) return replayAssistant(userId, existing, normalized);
		JobInsert insert = new JobInsert(userId, null, null, "ASSISTANT", key, AssistantPrompt.VERSION, properties.model());
		String payload = objectMapper.writeValueAsString(contextAfterId == null ? java.util.Map.of("question", normalized)
				: java.util.Map.of("question", normalized, "contextAfterId", contextAfterId));
		try {
			transaction.executeWithoutResult(status -> {
				insertWithinDailyLimit(userId, insert);
				aiJobMapper.insertResult(insert.getId(), payload, false);
			});
		} catch (DuplicateKeyException e) {
			return replayAssistant(userId, aiJobMapper.findJobByKey(key).orElseThrow(), normalized);
		}
		submit(insert.getId());
		return get(userId, insert.getId());
	}

	private JobResponse replayAssistant(long userId, JobRow existing, String question) {
		String saved = aiJobMapper.findResultBody(existing.id())
				.map(b -> readBody(objectMapper, b).path("question").asString()).orElse(null);
		if (!"ASSISTANT".equals(existing.feature()) || !question.equals(saved)) {
			throw new ApiException(HttpStatus.CONFLICT, "IDEMPOTENCY_KEY_REUSED", "같은 요청 키를 다른 질문에 쓸 수 없어요.");
		}
		return get(userId, existing.id());
	}

	private void lockPosting(long postingId) {
		if (aiJobMapper.lockPosting(postingId) == null)
			throw ApiException.notFound("POSTING_NOT_FOUND", "공고를 찾을 수 없어요.");
	}

	/** 최종 평가 전에는 평가용(EVAL) 공고의 추출 결과가 보이지 않게 막는다. 설정 app.ai.allow-eval-extract 로 푼다. */
	private void ensureEvalExtractAllowed(ExtractPostingRow posting) {
		if ("EVAL".equals(posting.evalSplit()) && !properties.allowEvalExtract())
			throw new ApiException(HttpStatus.CONFLICT, "EVAL_POSTING_LOCKED",
					"평가용 공고는 최종 평가가 끝날 때까지 AI 추출을 실행할 수 없어요.");
	}

	private void ensureNoActiveExtract(long postingId) {
		if (aiJobMapper.findActiveExtractForUpdate(postingId) != null)
			throw new ApiException(HttpStatus.CONFLICT, "EXTRACT_IN_PROGRESS", "이미 추출이 진행 중이에요. 완료 후 다시 시도해 주세요.");
	}

	/** 분석의 근거가 지워졌거나 분석이 없으면 그 이유 코드, 아니면 null. */
	private String hiddenReason(long userId, Long snapshotId) {
		if (snapshotId == null) {
			return null;
		}
		try {
			return "INVALIDATED".equals(analysisService.getAnalysis(userId, snapshotId).status())
					? "ANALYSIS_INVALIDATED" : null;
		} catch (ApiException e) {
			return "ANALYSIS_NOT_FOUND";
		}
	}

	private JobResponse replay(long userId, JobRow existing, CreateRequest request) {
		Long jobRoleId = "EXPERIMENT".equals(request.feature()) ? request.jobRoleId() : null;
		if (!existing.feature().equals(request.feature()) || "EXTRACT".equals(existing.feature())
				// 분석을 생략한 실험 요청은 처음 고른 최신 분석과 같은 요청으로 본다
				|| request.snapshotId() != null && !Objects.equals(existing.snapshotId(), request.snapshotId())
				|| !Objects.equals(existing.jobRoleId(), jobRoleId)) {
			throw new ApiException(HttpStatus.CONFLICT, "IDEMPOTENCY_KEY_REUSED", "같은 요청 키를 다른 요청에 쓸 수 없어요.");
		}
		return get(userId, existing.id());
	}

	private void submit(long jobId) {
		try {
			executor.execute(() -> runner.run(jobId));
		} catch (TaskRejectedException e) {
			aiJobMapper.changeStatus(jobId, "PENDING", "RUNNING");
			aiJobMapper.insertCallLog(jobId, null, null, "AI_BUSY");
			aiJobMapper.changeStatus(jobId, "RUNNING", "FAILED");
		}
	}

	private JobRow findOwned(long userId, long id) {
		return aiJobMapper.findJob(id).filter(j -> j.ownerId() == userId)
				.orElseThrow(() -> ApiException.notFound("AI_JOB_NOT_FOUND", "AI 작업을 찾을 수 없어요."));
	}

	/** JSON 칸을 읽는다. H2 는 문자열을 넣으면 JSON 문자열로 저장해서, 문자열이면 한 번 더 푼다. */
	static JsonNode readBody(ObjectMapper objectMapper, String raw) {
		JsonNode node = objectMapper.readTree(raw);
		return node.isString() ? objectMapper.readTree(node.asString()) : node;
	}

}
