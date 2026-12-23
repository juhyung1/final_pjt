package com.ssafy.jobslab.domain.ai.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ThreadLocalRandom;
import java.util.function.Function;
import java.util.function.IntConsumer;
import java.util.function.UnaryOperator;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.JobRow;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.ProposalInsert;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.RequirementInsert;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.SkillInsert;
import com.ssafy.jobslab.domain.ai.mapper.AiJobMapper;
import com.ssafy.jobslab.domain.notification.event.AiJobFinishedEvent;
import com.ssafy.jobslab.global.client.ai.AiChatClient;
import com.ssafy.jobslab.global.client.ai.AiChatClient.AiCompletion;
import com.ssafy.jobslab.global.client.ai.AiClientException;
import com.ssafy.jobslab.global.client.ai.AiProperties;
import com.ssafy.jobslab.global.error.ApiException;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * AI 작업 하나를 실행한다: PENDING → RUNNING → SUCCEEDED·FAILED.
 * <p>
 * 근거 검증에 실패하면 한 번만 다시 부르고, 또 실패하면 FAILED(AI_INVALID_OUTPUT)다.
 * 호출마다 ai_call_log 에 토큰·지연·실패 코드만 남기고 프롬프트·응답 원문은 남기지 않는다.
 * 기능(BRIEFING·EXPERIMENT·RETRO·EXTRACT·POSTING_HELPER·COVER_DRAFT·COVER_REVIEW·COVER_REWRITE·SKILL_TAG·JOB_COMPARE)마다 프롬프트와 검사기만 다르고 호출·재시도·캐시·저장은 같다.
 * 실패 코드는 마지막 호출 기록의 validation_error 에 "코드:세부" 로 적고, 조회 API 가 앞부분을 error.code 로 쓴다.
 */
@Component
public class AiJobRunner {

	static final int MAX_ATTEMPTS = 2;
	/** 결과 저장 트랜잭션을 교착 상태 등 잠금 실패로 지면 처음부터 다시 실행하는 최대 횟수 (W1-16 MySQL 점검). */
	static final int MAX_SAVE_ATTEMPTS = 3;
	/** 사용자가 중단한 작업(AiJobService.cancel)의 error.code. */
	static final String CANCELLED = "AI_JOB_CANCELLED";

	private static final Logger log = LoggerFactory.getLogger(AiJobRunner.class);

	private final AiJobMapper aiJobMapper;
	private final BriefingPrompt briefingPrompt;
	private final ExperimentPrompt experimentPrompt;
	private final ExtractPrompt extractPrompt;
	private final ExtractAllowList extractAllowList;
	private final RetroPrompt retroPrompt;
	private final PostingHelperPrompt postingHelperPrompt;
	private final CoverDraftPrompt coverDraftPrompt;
	private final CoverReviewPrompt coverReviewPrompt;
	private final CoverRewritePrompt coverRewritePrompt;
	private final SkillTagPrompt skillTagPrompt;
	private final JobComparePrompt jobComparePrompt;
	private final AssistantPrompt assistantPrompt;
	private final AiChatClient aiChatClient;
	private final AiProperties properties;
	private final ObjectMapper objectMapper;
	private final TransactionTemplate transaction;
	private final ApplicationEventPublisher events;
	/**
	 * 작업마다 지금 실행을 맡은 스레드. 중단하자마자 다시 시도하면 앞선 AI 호출이 끝나기 전에 같은 작업이 다시 RUNNING 이 되므로,
	 * 상태만으로는 늦게 온 앞선 답을 가릴 수 없다. 서버가 한 대라 메모리에 둔다.
	 */
	private final Map<Long, Thread> workers = new ConcurrentHashMap<>();

	public AiJobRunner(AiJobMapper aiJobMapper, BriefingPrompt briefingPrompt, ExperimentPrompt experimentPrompt,
			ExtractPrompt extractPrompt, ExtractAllowList extractAllowList, RetroPrompt retroPrompt, PostingHelperPrompt postingHelperPrompt,
			CoverDraftPrompt coverDraftPrompt, CoverReviewPrompt coverReviewPrompt, CoverRewritePrompt coverRewritePrompt, SkillTagPrompt skillTagPrompt, JobComparePrompt jobComparePrompt, AssistantPrompt assistantPrompt, AiChatClient aiChatClient, AiProperties properties, ObjectMapper objectMapper,
			PlatformTransactionManager transactionManager, ApplicationEventPublisher events) {
		this.aiJobMapper = aiJobMapper;
		this.briefingPrompt = briefingPrompt;
		this.experimentPrompt = experimentPrompt;
		this.extractPrompt = extractPrompt;
		this.extractAllowList = extractAllowList;
		this.retroPrompt = retroPrompt;
		this.postingHelperPrompt = postingHelperPrompt;
		this.coverDraftPrompt = coverDraftPrompt;
		this.coverReviewPrompt = coverReviewPrompt;
		this.coverRewritePrompt = coverRewritePrompt;
		this.skillTagPrompt = skillTagPrompt;
		this.jobComparePrompt = jobComparePrompt;
		this.assistantPrompt = assistantPrompt;
		this.aiChatClient = aiChatClient;
		this.properties = properties;
		this.objectMapper = objectMapper;
		this.transaction = new TransactionTemplate(transactionManager);
		this.events = events;
	}

	public void run(long jobId) {
		Optional<JobRow> found = aiJobMapper.findJob(jobId);
		if (found.isEmpty()) {
			return;
		}
		// RUNNING 으로 바꾸기 전에 적는다. 앞선 실행이 새 RUNNING 을 자기 것으로 보고 끝내는 틈이 없게 한다.
		Thread previous = workers.put(jobId, Thread.currentThread());
		if (aiJobMapper.changeStatus(jobId, "PENDING", "RUNNING") == 0) {
			// 이미 다른 스레드가 잡았다
			if (previous == null) {
				workers.remove(jobId, Thread.currentThread());
			} else {
				workers.replace(jobId, Thread.currentThread(), previous);
			}
			return;
		}
		JobRow job = found.get();
		try {
			if ("ASSISTANT".equals(job.feature())) {
				runAssistant(job);
			} else if ("EXPERIMENT".equals(job.feature())) {
				runExperiment(job);
			} else if ("EXTRACT".equals(job.feature())) {
				runExtract(job);
			} else if ("RETRO".equals(job.feature())) {
				runRetro(job);
			} else if ("POSTING_HELPER".equals(job.feature())) {
				runPostingHelper(job);
			} else if ("COVER_DRAFT".equals(job.feature())) {
				runCoverDraft(job);
			} else if ("COVER_REVIEW".equals(job.feature())) {
				runCoverReview(job);
			} else if ("COVER_REWRITE".equals(job.feature())) {
				runCoverRewrite(job);
			} else if ("SKILL_TAG".equals(job.feature())) {
				runSkillTag(job);
			} else if ("JOB_COMPARE".equals(job.feature())) {
				runJobCompare(job);
			} else {
				runBriefing(job);
			}
		} catch (AiClientException e) {
			fail(jobId, null, null, e.getCode());
		} catch (ApiException e) {
			fail(jobId, null, null, e.getCode()); // 분석·공고가 지워졌거나 접근할 수 없음
		} catch (RuntimeException e) {
			log.warn("ai_job={} 실행 오류: {}", jobId, e.getClass().getSimpleName());
			fail(jobId, null, null, "AI_JOB_FAILED");
		} finally {
			workers.remove(jobId, Thread.currentThread()); // 새 실행이 맡았으면 그대로 둔다
		}
	}

	/** 다시 시도한 새 실행이 이 작업을 맡았는지. 그렇다면 이 스레드의 답과 실패는 버린다. */
	private boolean isReplaced(long jobId) {
		return workers.get(jobId) != Thread.currentThread();
	}

	private void runAssistant(JobRow job) {
		if (!assistantPrompt.isEnabled()) {
			fail(job.id(), null, null, "ASSISTANT_NOT_READY");
			return;
		}
		JsonNode saved = aiJobMapper.findResultBody(job.id()).map(b -> AiJobService.readBody(objectMapper, b))
				.orElseGet(objectMapper::createObjectNode);
		AssistantPrompt.Input input = assistantPrompt.build(saved.path("question").asString(""),
				previousQuestions(job, saved.path("contextAfterId")));
		execute(job, new Call(AssistantPrompt.VERSION, AssistantPrompt.SYSTEM, null, input.inputJson(),
				"<data>\n" + input.inputJson() + "\n</data>",
				content -> AssistantValidator.validate(objectMapper, content, input)).withoutCache());
	}

	/** 같은 대화(contextAfterId 뒤)에서 본인이 물어 답을 받은 앞 질문을 오래된 것부터. contextAfterId 가 없으면 이어받지 않는다. */
	private List<String> previousQuestions(JobRow job, JsonNode contextAfterId) {
		if (!contextAfterId.isIntegralNumber()) {
			return List.of();
		}
		return aiJobMapper.findAssistantHistory(job.ownerId(), job.id(), contextAfterId.asLong(), AssistantPrompt.MAX_PREVIOUS)
				.reversed().stream().map(row -> savedQuestion(row.body())).filter(q -> !q.isBlank()).toList();
	}

	private String savedQuestion(String body) {
		try {
			return AiJobService.readBody(objectMapper, body).path("question").asString("");
		} catch (RuntimeException e) {
			return ""; // 한 행이 깨져도 이번 질문에는 답한다
		}
	}

	private void runBriefing(JobRow job) {
		BriefingPrompt.Input input = briefingPrompt.build(job.ownerId(), job.snapshotId());
		execute(job, new Call(BriefingPrompt.VERSION, BriefingPrompt.SYSTEM, input.analysisId(), input.inputJson(),
				input.userPrompt(), content -> BriefingValidator.validate(objectMapper, content, input)));
	}

	private void runExperiment(JobRow job) {
		ExperimentPrompt.Input input = experimentPrompt.build(job.ownerId(), job.snapshotId(), job.jobRoleId());
		execute(job, new Call(ExperimentPrompt.VERSION, ExperimentPrompt.SYSTEM, input.analysisId(),
				input.jobRoleId() + "\n" + input.inputJson(), input.userPrompt(),
				content -> ExperimentValidator.validate(objectMapper, content, input)));
	}

	private void runRetro(JobRow job) {
		RetroPrompt.Input input = retroPrompt.build(job.ownerId(), job.experimentId(), job.snapshotId());
		execute(job, new Call(RetroPrompt.VERSION, RetroPrompt.SYSTEM, input.analysisId(),
				input.experimentId() + "\n" + input.inputJson(), input.userPrompt(),
				content -> RetroValidator.validate(objectMapper, content, input)));
	}

	private void runPostingHelper(JobRow job) {
		PostingHelperPrompt.Input input = postingHelperPrompt.build(job.ownerId(), job.postingId());
		execute(job, new Call(PostingHelperPrompt.VERSION, PostingHelperPrompt.SYSTEM, null, input.inputJson(),
				input.userPrompt(), content -> PostingHelperValidator.validate(objectMapper, content, input),
				HELPER_RETRY_HINT, null, null, properties.helperModel(), HELPER_TEMPERATURE, null).withoutCache());
	}

	/** 자소서 작업의 문항·글은 ai_job 에 칸이 없어서, 만들 때 ai_result(validated=false)에 둔 입력을 읽는다. */
	private CoverRequests.Input coverInput(JobRow job) {
		return aiJobMapper.findResultBody(job.id()).map(b -> CoverRequests.readInput(objectMapper, b)).orElse(null);
	}

	private static ValidationResult withTextSource(ValidationResult result, String requestHash) {
		if (!result.ok()) {
			return result;
		}
		Map<String, Object> body = new LinkedHashMap<>(result.body());
		body.put("source", SkillTagTextRequests.SOURCE_TEXT);
		body.put("requestHash", requestHash);
		return new ValidationResult(body, null);
	}

	private void runCoverDraft(JobRow job) {
		CoverRequests.Input saved = coverInput(job);
		if (saved == null) {
			fail(job.id(), null, null, "AI_JOB_FAILED");
			return;
		}
		CoverDraftPrompt.Input input = coverDraftPrompt.build(job.ownerId(), job.postingId(), saved.questions(),
				saved.experienceIds());
		execute(job, new Call(CoverDraftPrompt.VERSION, CoverDraftPrompt.SYSTEM, null, input.inputJson(),
				input.userPrompt(),
				content -> withExperienceIds(CoverDraftValidator.validate(objectMapper, content, input), saved.experienceIds()),
				COVER_DRAFT_RETRY_HINT, COVER_DRAFT_MAX_TOKENS, null, null, null, null).withoutCache());
	}

	private void runCoverReview(JobRow job) {
		CoverRequests.Input saved = coverInput(job);
		if (saved == null) {
			fail(job.id(), null, null, "AI_JOB_FAILED");
			return;
		}
		CoverReviewPrompt.Input input = coverReviewPrompt.build(job.ownerId(), job.postingId(), saved.questions(),
				saved.experienceIds());
		execute(job, new Call(CoverReviewPrompt.VERSION, CoverReviewPrompt.SYSTEM, null, input.inputJson(),
				input.userPrompt(),
				content -> withExperienceIds(CoverReviewValidator.validate(objectMapper, content, input), saved.experienceIds()),
				COVER_REVIEW_RETRY_HINT, COVER_REVIEW_MAX_TOKENS, null, properties.coverModel(), COVER_TEMPERATURE, null).withoutCache());
	}

	private void runCoverRewrite(JobRow job) {
		CoverRequests.Input saved = coverInput(job);
		if (saved == null) {
			fail(job.id(), null, null, "AI_JOB_FAILED");
			return;
		}
		CoverRewritePrompt.Input input = coverRewritePrompt.build(job.ownerId(), job.postingId(), saved.questions(),
				saved.experienceIds());
		execute(job, new Call(CoverRewritePrompt.VERSION, CoverRewritePrompt.SYSTEM, null, input.inputJson(),
				input.userPrompt(),
				content -> withExperienceIds(CoverRewriteValidator.validate(objectMapper, content, input), saved.experienceIds()),
				COVER_REWRITE_RETRY_HINT, COVER_DRAFT_MAX_TOKENS, null, properties.coverModel(), COVER_TEMPERATURE, null).withoutCache());
	}

	/**
	 * 자소서 결과에 이 요청의 "사용할 경험" 선택(experienceIds, 안 보냈으면 null)을 담는다. 알림으로 결과를 다시 열 때 화면이 뺀 경험을
	 * 복원하는 데 쓴다.
	 */
	private static ValidationResult withExperienceIds(ValidationResult result, List<Long> experienceIds) {
		if (result.ok()) {
			result.body().put("experienceIds", experienceIds);
		}
		return result;
	}

	/** 경험이 지워졌거나 남의 것이면 build 가 ApiException(EXPERIENCE_NOT_FOUND)을 던져 run 이 FAILED 로 바꾼다. */
	private void runSkillTag(JobRow job) {
		SkillTagTextRequests.Input text = job.experienceId() == null
				? aiJobMapper.findResultBody(job.id()).map(b -> SkillTagTextRequests.readInput(objectMapper, b)).orElse(null)
				: null;
		if (text != null) { // 저장 전 글로 받는 추천: 경험 행·판 번호가 없고, 같은 글이어도 캐시 없이 새로 부른다
			SkillTagPrompt.Input input = skillTagPrompt.buildFromText(text.type(), text.text());
			execute(job, new Call(SkillTagPrompt.VERSION, SkillTagPrompt.SYSTEM, null, input.inputJson(), input.userPrompt(),
					content -> withTextSource(SkillTagValidator.validate(objectMapper, content, input), SkillTagTextRequests.hash(text)), SKILL_TAG_RETRY_HINT,
					null, null).withoutCache());
			return;
		}
		SkillTagPrompt.Input input = skillTagPrompt.build(job.ownerId(), job.experienceId());
		execute(job, new Call(SkillTagPrompt.VERSION, SkillTagPrompt.SYSTEM, null, input.inputJson(),
				input.userPrompt(), content -> SkillTagValidator.validate(objectMapper, content, input),
				SKILL_TAG_RETRY_HINT, null, input.revision()));
	}

	/**
	 * 직무 비교의 직무 쌍은 만들 때 ai_result(validated=false)에 둔 입력에서 읽고, 입력은 그 쌍에서 같은 JSON 으로 다시 만든다.
	 * 직무가 지워졌으면 build 가 ApiException(JOB_ROLE_NOT_FOUND)을 던져 run 이 FAILED 로 바꾸고, 그 뒤에 근거가 비었거나 공고 요구 근거가 없으면 JOB_COMPARE_EVIDENCE_EMPTY 다.
	 */
	private void runJobCompare(JobRow job) {
		JobCompareRequests.Pair pair = aiJobMapper.findResultBody(job.id())
				.map(b -> JobCompareRequests.readPair(objectMapper, b)).orElse(null);
		if (pair == null) {
			fail(job.id(), null, null, "AI_JOB_FAILED");
			return;
		}
		JobComparePrompt.Input input = jobComparePrompt.build(pair.low(), pair.high());
		if (!input.emptyRoleKeys().isEmpty()) {
			fail(job.id(), null, null, "JOB_COMPARE_EVIDENCE_EMPTY");
			return;
		}
		execute(job, new Call(JobComparePrompt.VERSION, JobComparePrompt.SYSTEM, null, input.inputJson(),
				input.userPrompt(), content -> JobCompareValidator.validate(objectMapper, content, input),
				JOB_COMPARE_RETRY_HINT).withoutCache()); // 처음 요청은 고정 키(job-compare-a-b)로 재생되고, 새 키는 "다시 받기"라 새 답을 받는다
	}

	private void runExtract(JobRow job) {
		ExtractPrompt.Input input = extractPrompt.build(job.postingId());
		ExtractPostProcessor.SkillLookup lookup = name -> aiJobMapper.findSkillIdByName(name).map(
				id -> new ExtractPostProcessor.SkillRef(id, aiJobMapper.findSkillCompetencyId(id).orElse(null)));
		// 캐시에는 후처리를 거친 결과가 들어가지만 그 결과는 기술 사전의 그때 상태에 의존한다. 캐시가 맞으면 더한 항목만 빼고 지금 사전으로 다시 더한다.
		UnaryOperator<String> refreshCached = cached -> {
			@SuppressWarnings("unchecked")
			Map<String, Object> body = objectMapper.readValue(cached, LinkedHashMap.class);
			ValidationResult refreshed = ExtractPostProcessor.addAllowListItems(
					ExtractPostProcessor.withoutAdded(new ValidationResult(body, null)), input.body(),
					extractAllowList.names(), input.competencyIds(), lookup);
			return objectMapper.writeValueAsString(refreshed.body());
		};
		execute(job, new Call(ExtractPrompt.VERSION, ExtractPrompt.SYSTEM, null,
				input.postingId() + "\n" + input.inputJson(), input.userPrompt(),
				content -> ExtractPostProcessor.addAllowListItems(ExtractValidator.validate(objectMapper, content, input),
						input.body(), extractAllowList.names(), input.competencyIds(), lookup),
				EXTRACT_RETRY_HINT, null, null, properties.extractModel(), properties.extractTemperature(),
				refreshCached));
	}

	/** 공고 도우미의 temperature. 모델만 따로 정하고 temperature 는 다른 기능의 기본값과 같은 값을 쓴다 (12/23 비교도 이 값). */
	static final double HELPER_TEMPERATURE = 0.2;

	static final String EVIDENCE_RETRY_HINT = "근거 id 는 <data> 안의 id 만 쓰고, 출력 모양과 규칙을 지켜 다시 써라.";
	static final String HELPER_RETRY_HINT = "requirementIds 는 requirements 의 id, experienceIds 는 experiences 의 id, "
			+ "competencyId 는 gaps 의 competencyId 만 쓰고, 입력에 없는 숫자를 쓰지 말고, 출력 모양과 규칙을 지켜 다시 써라.";
	/** 초안은 문항 3개 × 2000자까지 쓸 수 있어서 기본 상한(3000)으로는 JSON 이 잘릴 수 있다. */
	static final int COVER_DRAFT_MAX_TOKENS = 8000;
	static final String COVER_DRAFT_RETRY_HINT = "experienceIds 는 experiences 의 id, requirementIds 는 requirements 의 id 만 쓰고, "
			+ "answers 는 questions 와 같은 개수로 문항마다 하나씩만 쓰고(요구마다 답을 나누지 말고 문단으로 나누고), 글자 수는 limit 을 넘지 말고, 문항마다 경험 근거가 있는 문단을 하나 이상 두고, "
			+ "입력에 없는 숫자를 쓰지 말고, 출력 모양과 규칙을 지켜 다시 써라.";
	/** 첨삭·다시 쓰기의 temperature. 모델만 따로 정하고 다른 기능의 기본값과 같은 값을 쓴다 (12/23 시험도 이 값). */
	static final double COVER_TEMPERATURE = 0.2;
	/** 문항 3개의 구조 진단까지 담으면 기본값(3000)이 모자랄 수 있다. */
	static final int COVER_REVIEW_MAX_TOKENS = 8000;
	static final String COVER_REVIEW_RETRY_HINT = "diagnosis 는 문항마다 하나씩 쓰고, checks 에는 일곱 항목을 모두 쓰고, "
			+ "WEAK·MISSING 에는 question 을 꼭 쓰고, quote 는 answers 의 text 에서 글자 그대로 복사하고, requirementId 는 missing 의 id, "
			+ "experienceIds 는 experiences 의 id 만 쓰고, 입력에 없는 숫자를 쓰지 말고, suggestions 의 text 는 조언이 아니라 글에 넣을 문장으로 쓰고, no 는 제안 순번이 아니라 문항 번호로 쓰고, "
			+ "출력 모양과 규칙을 지켜 다시 써라.";
	static final String COVER_REWRITE_RETRY_HINT = "answers 는 문항마다 하나씩 쓰고, text 에 다시 쓴 글 전체를 넣고, 글자 수는 limit 을 넘지 말고, "
			+ "글·보완 답변·경험에 없는 숫자를 쓰지 말고, 출력 모양과 규칙을 지켜 다시 써라.";
	static final String SKILL_TAG_RETRY_HINT = "competencyId 는 competencies 의 id 만 쓰고, level 은 1 또는 2 만 쓰고, "
			+ "suggestions 를 하나 이상 쓰고, 출력 모양과 규칙을 지켜 다시 써라.";
	static final String JOB_COMPARE_RETRY_HINT = "items 는 WORK·COMPETENCY·POSTING 3개를 순서대로 쓰고, 각 직무 문장에는 그 직무 근거 id 만 1~3개 붙이고, "
			+ "문장에 적은 기술 이름마다 그 이름이 있는 근거 id 를 붙이고, 근거 문장을 그대로 옮기지 말고, 회사 이름·연차·입력에 없는 숫자를 쓰지 말고, 존댓말로 끝내요.";
	static final String EXTRACT_RETRY_HINT = "competencyId 는 competencies 의 id 만 쓰고, quote 는 body 의 문장을 "
			+ "글자 그대로 복사하고, 출력 모양과 규칙을 지켜 다시 써라.";

	/**
	 * 기능마다 다른 부분: 프롬프트 버전·시스템 프롬프트·입력·검사기·재호출 안내. hashSource 는 같은 입력 캐시의 키가 된다.
	 * analysisId 는 분석 기반 기능만 (캐시 결과에 그 분석 id 를 다시 적는다).
	 * sourceRevision 은 역량 추천(SKILL_TAG)만: 모델이 읽은 경험의 판 번호. 추천을 저장할 때 그대로 적어, 읽은 뒤에 경험이 고쳐지면 낡은 추천으로 보이게 한다.
	 * reuseCached 가 false 면 같은 입력 캐시를 쓰지 않고 항상 AI 를 부른다 (withoutCache). 자소서 초안·첨삭과 공고 도우미는 같은 입력의
	 * 재요청을 같은 Idempotency-Key 의 재생이 맡고, 새 키로 오는 "다시 만들기"는 AI 를 다시 불러야 해서 캐시를 끈다.
	 */
	private record Call(String version, String system, Long analysisId, String hashSource, String userPrompt,
			Function<String, ValidationResult> validator, String retryHint, Integer maxTokens, Integer sourceRevision,
			String model, Double temperature, UnaryOperator<String> refreshCached, boolean reuseCached) {

		Call(String version, String system, Long analysisId, String hashSource, String userPrompt,
				Function<String, ValidationResult> validator) {
			this(version, system, analysisId, hashSource, userPrompt, validator, EVIDENCE_RETRY_HINT, null, null, null, null, null, true);
		}

		Call(String version, String system, Long analysisId, String hashSource, String userPrompt,
				Function<String, ValidationResult> validator, String retryHint) {
			this(version, system, analysisId, hashSource, userPrompt, validator, retryHint, null, null, null, null, null, true);
		}

		Call(String version, String system, Long analysisId, String hashSource, String userPrompt,
				Function<String, ValidationResult> validator, String retryHint, Integer maxTokens) {
			this(version, system, analysisId, hashSource, userPrompt, validator, retryHint, maxTokens, null, null, null, null, true);
		}

		Call(String version, String system, Long analysisId, String hashSource, String userPrompt,
				Function<String, ValidationResult> validator, String retryHint, Integer maxTokens, Integer sourceRevision) {
			this(version, system, analysisId, hashSource, userPrompt, validator, retryHint, maxTokens, sourceRevision, null,
					null, null, true);
		}

		Call(String version, String system, Long analysisId, String hashSource, String userPrompt,
				Function<String, ValidationResult> validator, String retryHint, Integer maxTokens, Integer sourceRevision,
				String model, Double temperature, UnaryOperator<String> refreshCached) {
			this(version, system, analysisId, hashSource, userPrompt, validator, retryHint, maxTokens, sourceRevision, model,
					temperature, refreshCached, true);
		}

		Call withoutCache() {
			return new Call(version, system, analysisId, hashSource, userPrompt, validator, retryHint, maxTokens,
					sourceRevision, model, temperature, refreshCached, false);
		}

		String modelOr(String defaultModel) {
			return model == null ? defaultModel : model;
		}
	}

	private void execute(JobRow job, Call call) {
		String model = call.modelOr(properties.model());
		// 기능 전용 temperature 가 있으면 캐시 키에도 넣는다 (temperature 가 달라지면 같은 입력이어도 다시 부른다)
		String temperatureKey = call.temperature() == null ? "" : "\ntemperature=" + call.temperature();
		String inputHash = sha256(call.version() + "\n" + model + temperatureKey + "\n" + call.hashSource());
		aiJobMapper.updateInput(job.id(), inputHash, call.version(), model);

		Optional<String> cached = call.reuseCached()
				? aiJobMapper.findCachedBody(job.ownerId(), job.feature(), inputHash, job.id())
				: Optional.empty();
		if (cached.isPresent()) {
			ObjectNode body = (ObjectNode) AiJobService.readBody(objectMapper, cached.get());
			if (call.analysisId() != null) {
				body.put("analysisId", call.analysisId());
			}
			String cachedBody = objectMapper.writeValueAsString(body);
			succeed(job, call.refreshCached() == null ? cachedBody : call.refreshCached().apply(cachedBody),
					call.sourceRevision());
			log.info("ai_job={} feature={} cache=hit", job.id(), job.feature());
			return;
		}

		String userPrompt = call.userPrompt();
		String lastError = null;
		for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
			if (attempt > 1 && isStopped(job.id())) {
				// 첫 답을 기록하는 사이 중단했다. 다시 부르지 않고, 마지막 기록을 중단으로 남긴다(화면이 마지막 기록의 코드를 보여 준다)
				fail(job.id(), null, null, CANCELLED);
				return;
			}
			long start = System.nanoTime();
			AiCompletion completion;
			try {
				if (call.temperature() != null && call.maxTokens() != null) {
					completion = aiChatClient.complete(call.system(), userPrompt, model, call.temperature(), call.maxTokens());
				} else if (call.temperature() != null) {
					completion = aiChatClient.complete(call.system(), userPrompt, model, call.temperature());
				} else {
					completion = call.maxTokens() == null ? aiChatClient.complete(call.system(), userPrompt)
							: aiChatClient.complete(call.system(), userPrompt, call.maxTokens());
				}
			} catch (AiClientException e) {
				fail(job.id(), null, elapsedMs(start), e.getCode());
				log.info("ai_job={} feature={} attempt={} latencyMs={} ok=false error={} detail={}", job.id(), job.feature(),
						attempt, elapsedMs(start), e.getCode(), e.getMessage()); // detail: HTTP 상태 코드 또는 예외 종류만
				return;
			}
			int latency = elapsedMs(start);
			ValidationResult result = call.validator().apply(completion.content());
			log.info("ai_job={} feature={} attempt={} latencyMs={} tokens={} ok={}", job.id(), job.feature(), attempt,
					latency, completion.totalTokens(), result.ok());
			if (isStopped(job.id())) {
				fail(job.id(), completion.totalTokens(), latency, CANCELLED);
				return;
			}
			if (result.ok()) {
				aiJobMapper.insertCallLog(job.id(), completion.totalTokens(), latency, null);
				succeed(job, objectMapper.writeValueAsString(result.body()), call.sourceRevision());
				return;
			}
			lastError = result.error();
			if (attempt < MAX_ATTEMPTS) {
				aiJobMapper.insertCallLog(job.id(), completion.totalTokens(), latency, "AI_INVALID_OUTPUT:" + lastError);
				// 무엇이 틀렸는지만 알려 주고 같은 데이터로 다시 쓰게 한다.
				userPrompt = call.userPrompt() + "\n\n이전 응답이 규칙을 어겼다(" + lastError + "). " + call.retryHint();
			} else {
				fail(job.id(), completion.totalTokens(), latency, "AI_INVALID_OUTPUT:" + lastError);
			}
		}
	}

	/** 결과와 (실험 제안이면 제안 행, 공고 추출이면 요구 역량 행을) 한 트랜잭션으로 저장한 뒤 SUCCEEDED 로 바꾼다. */
	private void succeed(JobRow job, String body, Integer sourceRevision) {
		retryOnLockFailure(() -> saveResult(job, body, sourceRevision), attempt -> {
			log.info("ai_job={} 결과 저장 잠금 충돌, 다시 저장 ({}회째)", job.id(), attempt + 1);
			sleepQuietly(ThreadLocalRandom.current().nextLong(20, 100) * attempt);
		});
	}

	/**
	 * 같은 새 기술이 나오는 공고를 동시에 추출하면 MySQL 에서 기술 행 잠금과 다른 추출의 요구 삭제 범위 잠금이 엇갈려
	 * 교착 상태가 날 수 있다 (12/03 점검, 5회 중 1회). 진 쪽 트랜잭션은 통째로 되돌려지므로 처음부터 다시 실행해도 된다.
	 * 잠금 실패가 아닌 예외와 마지막 시도의 실패는 그대로 던진다.
	 */
	static void retryOnLockFailure(Runnable work, IntConsumer beforeRetry) {
		for (int attempt = 1;; attempt++) {
			try {
				work.run();
				return;
			} catch (PessimisticLockingFailureException e) {
				if (attempt >= MAX_SAVE_ATTEMPTS) {
					throw e;
				}
				beforeRetry.accept(attempt);
			}
		}
	}

	private static void sleepQuietly(long millis) {
		try {
			Thread.sleep(millis);
		} catch (InterruptedException e) {
			Thread.currentThread().interrupt();
		}
	}

	private boolean isTextSource(String body) {
		return SkillTagTextRequests.SOURCE_TEXT.equals(AiJobService.readBody(objectMapper, body).path("source").asString(null));
	}

	private boolean isTextSkillTag(JobRow job, String body) {
		return "SKILL_TAG".equals(job.feature()) && job.experienceId() == null && isTextSource(body);
	}

	private void saveResult(JobRow job, String body, Integer sourceRevision) {
		transaction.executeWithoutResult(status -> {
			if ("SKILL_TAG".equals(job.feature()) && !(job.experienceId() == null && isTextSource(body))) {
				saveSkillTagSuggestions(job, sourceRevision, AiJobService.readBody(objectMapper, body).get("suggestions"));
			}
			if ("EXPERIMENT".equals(job.feature())) {
				for (JsonNode p : AiJobService.readBody(objectMapper, body).get("proposals")) {
					aiJobMapper.insertProposal(new ProposalInsert(job.id(), job.ownerId(), job.jobRoleId(),
							p.get("task").asString(), p.get("budgetMinutes").asInt(),
							p.get("expectedOutput").asString(), p.get("criterion").asString(),
							p.get("retroQuestion").asString()));
				}
			}
			if ("EXTRACT".equals(job.feature())) {
				saveRequirements(job.postingId(), AiJobService.readBody(objectMapper, body).get("requirements"));
			}
			if (job.feature().startsWith("COVER_") || isTextSkillTag(job, body) || "JOB_COMPARE".equals(job.feature())
					|| "ASSISTANT".equals(job.feature())) {
				aiJobMapper.updateResult(job.id(), body, true); // 만들 때 둔 입력을 결과로 덮는다
			} else {
				aiJobMapper.insertResult(job.id(), body, true);
			}
			if (aiJobMapper.changeStatus(job.id(), "RUNNING", "SUCCEEDED") == 1 && !isReplaced(job.id())) {
				// 이 트랜잭션 안에서 발행한다. 알림 리스너는 AFTER_COMMIT 이라 결과·상태가 커밋된 뒤에만 알림이 생기고,
				// 잠금 실패로 롤백돼 다시 저장하면(retryOnLockFailure) 롤백된 시도의 이벤트는 버려져 한 번만 나간다.
				events.publishEvent(new AiJobFinishedEvent(job.id(), true));
			} else {
				status.setRollbackOnly(); // 저장하는 사이 사용자가 중단했거나(cancel) 새 실행이 맡았다. 결과를 남기지 않고 알리지도 않는다
			}
		});
	}

	/**
	 * 역량 추천을 skill_tag_suggestion 에 PENDING 으로 저장한다(순서대로 rank 1부터, 캐시 적중 때도 같다).
	 * 경험 행을 FOR UPDATE 로 잠가 삭제·수정과 엇갈리지 않게 한다. 그 사이 경험이 지워졌으면 FK 오류 대신
	 * EXPERIENCE_NOT_FOUND 를 던져 이 저장 트랜잭션을 되돌리고 작업을 FAILED 로 만든다.
	 * 판 번호는 모델이 읽은 때의 값(sourceRevision)을 적는다. 읽은 뒤 경험이 고쳐졌으면 조회에서 stale 로 보인다.
	 */
	private void saveSkillTagSuggestions(JobRow job, Integer sourceRevision, JsonNode suggestions) {
		Integer current = job.experienceId() == null ? null : aiJobMapper.lockExperienceRevision(job.experienceId());
		if (current == null) {
			throw ApiException.notFound("EXPERIENCE_NOT_FOUND", "경험 기록을 찾을 수 없어요.");
		}
		int revision = sourceRevision == null ? current : sourceRevision;
		int rank = 1;
		for (JsonNode s : suggestions) {
			JsonNode reason = s.get("reason");
			aiJobMapper.insertSkillTagSuggestion(job.experienceId(), job.id(), s.get("competencyId").asLong(), revision,
					rank++, s.get("level").asInt(), reason == null || reason.isNull() ? null : reason.asString());
		}
	}

	/**
	 * 검수 전 AI 추출을 새 결과로 바꾼다. 검수했거나 사람이 넣은 같은 요구가 이미 있으면 다시 넣지 않는다.
	 * 기술 이름은 이름·별칭(대소문자 무시)으로 찾고, 없으면 모델이 고른 역량 아래 새 기술로 만든다.
	 * 별칭과 원래 이름(JS·JavaScript)이 함께 오면 같은 기술이므로 처음 것만 넣는다.
	 */
	private void saveRequirements(long postingId, JsonNode requirements) {
		aiJobMapper.deletePendingAiRequirements(postingId);
		Set<String> saved = new HashSet<>();
		for (JsonNode r : requirements) {
			long competencyId = r.get("competencyId").asLong();
			JsonNode skillNode = r.get("skill");
			Long skillId = skillNode == null || skillNode.isNull() ? null
					: resolveSkill(skillNode.asString(), competencyId);
			Long ownCompetency = skillId == null ? competencyId : null;
			if (!saved.add(skillId != null ? "s:" + skillId : "c:" + competencyId)
					|| aiJobMapper.existsSettledRequirement(postingId, ownCompetency, skillId)) {
				continue;
			}
			aiJobMapper.insertRequirement(new RequirementInsert(postingId, ownCompetency, skillId,
					r.get("requirementType").asString(), r.get("quote").asString(), r.get("quoteStart").asInt(),
					r.get("quoteEnd").asInt()));
		}
	}

	private long resolveSkill(String name, long competencyId) {
		Optional<Long> found = aiJobMapper.findSkillIdByName(name);
		if (found.isPresent()) {
			return found.get();
		}
		SkillInsert skill = new SkillInsert(competencyId, name);
		try {
			aiJobMapper.insertSkill(skill);
			return skill.getId();
		} catch (DuplicateKeyException e) {
			// 다른 추출이 같은 기술을 먼저 만들었다. MySQL 기본 격리(REPEATABLE READ)에서는 보통 SELECT 가
			// 첫 조회 때의 스냅숏을 보므로, 잠금 읽기(현재 값)로 다시 찾는다.
			return aiJobMapper.findSkillIdByNameForUpdate(name).orElseThrow();
		}
	}

	/** 실행하는 동안 사용자가 중단했는지(cancel 은 상태를 RUNNING 에서 FAILED 로 바꾼다). 중단 뒤 새 실행이 맡은 경우도 같다. */
	private boolean isStopped(long jobId) {
		return isReplaced(jobId) || aiJobMapper.findJob(jobId).filter(job -> "RUNNING".equals(job.status())).isEmpty();
	}

	private void fail(long jobId, Integer tokens, Integer latencyMs, String error) {
		transaction.executeWithoutResult(status -> {
			failFrom(jobId, "RUNNING", tokens, latencyMs, error);
			// 상태를 바꿔 본 뒤에 본다. 새 실행의 RUNNING 을 바꿨거나 새 실행의 기록 뒤에 중단 기록을 남겼으면 되돌린다.
			if (isReplaced(jobId)) {
				status.setRollbackOnly();
				log.info("ai_job={} 다시 시도한 새 실행이 있어 앞선 결과를 버림 tokens={}", jobId, tokens);
			}
		});
	}

	/**
	 * 작업을 FAILED 로 만드는 공통 경로. 실행 중 실패는 RUNNING 에서, 재시작 정리(AiJobRecovery)는 PENDING·RUNNING 에서 온다.
	 * 실패 때 다른 테이블을 바꾸는 기능은 없다(EXTRACT 도 요구 사항은 성공 저장 트랜잭션에서만 바뀐다).
	 */
	void failFrom(long jobId, String from, Integer tokens, Integer latencyMs, String error) {
		if (aiJobMapper.findJob(jobId).isEmpty()) {
			return; // 작업 행이 없으면 기록할 곳이 없다. SKILL_TAG 는 경험을 지워도 작업 행을 남기므로(experience_id 만 비운다) 보통 여기 오지 않는다
		}
		// 상태를 먼저 바꿔 본 결과로 기록할 코드를 정한다. 중단(cancel)과 겹쳐도 한쪽만 상태를 바꾸므로 기록과 상태가 어긋나지 않는다.
		transaction.executeWithoutResult(status -> {
			if (aiJobMapper.changeStatus(jobId, from, "FAILED") == 1) {
				aiJobMapper.insertCallLog(jobId, tokens, latencyMs, error);
				events.publishEvent(new AiJobFinishedEvent(jobId, false)); // 알림 리스너는 커밋된 뒤에 돈다
			} else {
				// 실행하는 동안 사용자가 중단했다. 쓴 토큰만 남기고, 화면에는 이 오류 대신 중단으로 보이게 한다
				aiJobMapper.insertCallLog(jobId, tokens, latencyMs, CANCELLED);
			}
		});
	}

	private static int elapsedMs(long startNanos) {
		return (int) ((System.nanoTime() - startNanos) / 1_000_000);
	}

	static String sha256(String text) {
		try {
			byte[] hash = MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8));
			return HexFormat.of().formatHex(hash);
		} catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}

	/** error.code 에 맞는 화면 문구. */
	static final Map<String, String> ERROR_MESSAGES = Map.ofEntries(
			Map.entry("AI_INVALID_OUTPUT", "AI 응답이 근거 확인을 통과하지 못했어요. 다시 시도해 주세요."),
			Map.entry("AI_UNAVAILABLE", "AI 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요."),
			Map.entry("AI_NOT_CONFIGURED", "AI 설정이 아직 준비되지 않았어요."),
			Map.entry("AI_BUSY", "AI 요청이 많아요. 잠시 후 다시 시도해 주세요."),
			Map.entry("AI_JOB_INTERRUPTED", "서버가 다시 시작되어 AI 작업이 멈췄어요. 다시 시도해 주세요."),
			Map.entry(CANCELLED, "중단한 요청이에요. 다시 시도하면 결과를 받을 수 있어요."),
			Map.entry("ANALYSIS_NOT_FOUND", "분석 결과를 찾을 수 없어요."),
			Map.entry("POSTING_NOT_FOUND", "공고를 찾을 수 없어요."),
			Map.entry("JOB_ROLE_NOT_FOUND", "직무를 찾을 수 없어요."),
			Map.entry("JOB_COMPARE_EVIDENCE_EMPTY", "비교할 근거가 없는 직무가 있어요."),
			Map.entry("EXPERIMENT_NOT_FOUND", "실험을 찾을 수 없어요. 지운 실험의 코칭은 볼 수 없어요."),
			Map.entry("EXPERIENCE_NOT_FOUND", "경험 기록을 찾을 수 없어요. 지운 경험의 역량 추천은 볼 수 없어요."),
			Map.entry("POSTING_BODY_EMPTY", "본문이 없는 공고는 추출할 수 없어요."),
			Map.entry("POSTING_REQUIREMENTS_EMPTY", "요구 역량을 검수하는 중인 공고라 AI 도우미를 쓸 수 없어요."),
			Map.entry("EVAL_POSTING_LOCKED", "평가용 공고는 최종 평가가 끝날 때까지 AI 도우미를 쓸 수 없어요."),
			Map.entry("ANALYSIS_INVALIDATED", "근거 기록이 지워져 이 결과를 보여 줄 수 없어요. 분석을 다시 실행해 주세요."));

}
