package com.ssafy.jobslab.domain.coverletter.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;
import com.ssafy.jobslab.domain.coverletter.dto.CoverLetterDtos;
import com.ssafy.jobslab.domain.coverletter.dto.CoverLetterDtos.AiRow;
import com.ssafy.jobslab.domain.coverletter.dto.CoverLetterDtos.CoverLetter;
import com.ssafy.jobslab.domain.coverletter.dto.CoverLetterDtos.Item;
import com.ssafy.jobslab.domain.coverletter.dto.CoverLetterDtos.ListRow;
import com.ssafy.jobslab.domain.coverletter.dto.CoverLetterDtos.Question;
import com.ssafy.jobslab.domain.coverletter.dto.CoverLetterDtos.Row;
import com.ssafy.jobslab.domain.coverletter.dto.CoverLetterDtos.SaveRequest;
import com.ssafy.jobslab.domain.coverletter.mapper.CoverLetterMapper;
import com.ssafy.jobslab.global.error.ApiException;

import tools.jackson.databind.ObjectMapper;

/**
 * 내가 쓴 자소서를 공고마다 한 건 저장하고 모아 본다 (WT-07, 12/23, 회원 전용). 외부 AI 는 부르지 않는다.
 * <p>
 * 저장은 화면이 읽었던 version(baseVersion)이 지금 version 과 같을 때만 받는다. 다르면 다른 기기·탭에서 먼저 저장한 것이라
 * 409 COVER_LETTER_CONFLICT 로 막는다(먼저 쓴 글이 말없이 사라지지 않게). 저장·삭제는 지원 상태와 같은 방식으로 users 행을 먼저 잠가
 * 같은 사람의 동시 저장과 탈퇴를 차례로 처리한다.
 */
@Service
@Transactional
public class CoverLetterService {

	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

	private final CoverLetterMapper mapper;
	private final AnalysisInputLock userLock;
	private final ObjectMapper json;
	private final Clock clock = Clock.system(SEOUL);

	public CoverLetterService(CoverLetterMapper mapper, AnalysisInputLock userLock, ObjectMapper json) {
		this.mapper = mapper;
		this.userLock = userLock;
		this.json = json;
	}

	/** 저장한 글과, 저장한 글이 없는 공고의 AI 결과를 최근 순으로. 공고마다 한 줄이라 쪽을 나누지 않는다. */
	@Transactional(readOnly = true)
	public List<Item> list(long userId) {
		LocalDate today = LocalDate.now(clock);
		return Stream.concat(mapper.findAll(userId).stream().map(r -> saved(r, today)),
				mapper.findAiOnly(userId).stream().map(r -> aiOnly(r, today)))
				.sorted(Comparator.comparing(Item::updatedAt).reversed())
				.toList();
	}

	/** 저장한 글. 없으면 404 COVER_LETTER_NOT_FOUND. */
	@Transactional(readOnly = true)
	public CoverLetter get(long userId, long postingId) {
		return mapper.find(userId, postingId).map(this::letter)
				.orElseThrow(() -> ApiException.notFound("COVER_LETTER_NOT_FOUND", "저장한 자소서가 없어요."));
	}

	/** 저장한다. 400 COVER_LETTER_INVALID·COVER_LETTER_EMPTY, 404 POSTING_NOT_FOUND, 409 COVER_LETTER_CONFLICT. */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public CoverLetter save(long userId, long postingId, SaveRequest request) {
		String questions = json.writeValueAsString(checkedQuestions(request.questions()));
		String excluded = excludedText(request.excludedExperienceIds());

		userLock.lock(userId);
		if (!mapper.postingExists(postingId)) {
			throw postingNotFound();
		}
		LocalDateTime now = LocalDateTime.now(clock).withNano(0);
		Optional<Row> current = mapper.find(userId, postingId);
		if (current.isPresent()) {
			if (current.get().version() != request.baseVersion()) {
				throw new ApiException(HttpStatus.CONFLICT, "COVER_LETTER_CONFLICT", "이 공고에 먼저 저장한 자소서가 있어요.");
			}
			mapper.update(userId, postingId, questions, excluded, request.finished(), now);
		} else {
			// 다른 곳에서 지운 글(baseVersion 이 0 이 아님)도 새로 만든다. 지금 화면의 글을 잃지 않는 쪽이다.
			// 첫 version 은 1 이 아니라 지금 시각(밀리초)이다. 지우고 다시 만든 글이 옛 글과 같은 번호를 받아, 옛 화면의 저장이 통과하는 일을 막는다.
			try {
				mapper.insert(userId, postingId, questions, excluded, request.finished(), clock.millis(), now);
			} catch (DataIntegrityViolationException e) {
				// users 를 잠가 UNIQUE 충돌은 없다. 확인 직후 공고가 지워진 FK 오류만 404 로 바꾼다.
				if (!mapper.postingExists(postingId)) {
					throw postingNotFound();
				}
				throw e;
			}
		}
		return letter(mapper.find(userId, postingId).orElseThrow());
	}

	/** 지운다. 이미 없어도 같은 결과다. AI 작업 기록은 지우지 않는다. */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public void delete(long userId, long postingId) {
		userLock.lock(userId);
		mapper.delete(userId, postingId);
	}

	private List<Question> checkedQuestions(List<Question> list) {
		if (list == null || list.isEmpty() || list.size() > CoverLetterDtos.MAX_QUESTIONS || list.contains(null)) {
			throw invalid("문항은 1~" + CoverLetterDtos.MAX_QUESTIONS + "개여야 해요.");
		}
		List<Question> clean = list.stream()
				.map(q -> new Question(q.question() == null ? "" : q.question(), q.limit(), q.text() == null ? "" : q.text())).toList();
		for (Question q : clean) {
			if (length(q.question()) > CoverLetterDtos.MAX_QUESTION_CHARS) {
				throw invalid("문항은 " + CoverLetterDtos.MAX_QUESTION_CHARS + "자까지 저장할 수 있어요.");
			}
			if (length(q.text()) > CoverLetterDtos.MAX_TEXT_CHARS) {
				throw invalid("글은 문항마다 " + CoverLetterDtos.MAX_TEXT_CHARS + "자까지 저장할 수 있어요.");
			}
			if (q.limit() < CoverLetterDtos.MIN_LIMIT || q.limit() > CoverLetterDtos.MAX_LIMIT) {
				throw invalid("글자 수 제한은 " + CoverLetterDtos.MIN_LIMIT + "~" + CoverLetterDtos.MAX_LIMIT + "자여야 해요.");
			}
		}
		if (clean.stream().allMatch(q -> q.question().isBlank() && q.text().isBlank())) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "COVER_LETTER_EMPTY", "문항이나 글을 먼저 입력해 주세요.");
		}
		return clean;
	}

	/** 화면 선택을 되살리는 값이라 내 경험인지 여기서 확인하지 않는다(AI 요청 때 서버가 다시 확인한다). */
	private static String excludedText(List<Long> ids) {
		if (ids == null || ids.isEmpty()) {
			return null;
		}
		if (ids.size() > CoverLetterDtos.MAX_EXCLUDED || ids.contains(null)) {
			throw invalid("뺀 경험은 " + CoverLetterDtos.MAX_EXCLUDED + "개까지 저장할 수 있어요.");
		}
		return ids.stream().distinct().map(String::valueOf).collect(Collectors.joining(","));
	}

	private List<Question> questions(String text) {
		return List.of(json.readValue(text, Question[].class));
	}

	private CoverLetter letter(Row r) {
		List<Long> excluded = r.excludedExperienceIds() == null ? List.of()
				: Arrays.stream(r.excludedExperienceIds().split(",")).map(Long::valueOf).toList();
		return new CoverLetter(r.postingId(), questions(r.questions()), excluded, r.finished(), r.version(), r.updatedAt());
	}

	private Item saved(ListRow r, LocalDate today) {
		List<Question> questions = questions(r.questions());
		int written = (int) questions.stream().filter(q -> !q.text().isBlank()).count();
		return new Item(r.postingId(), r.title(), r.company(), r.expiresAt(), expired(r.expiresAt(), today),
				r.finished() ? "FINISHED" : "WRITING", questions.size(), written, null, null, r.updatedAt());
	}

	private static Item aiOnly(AiRow r, LocalDate today) {
		return new Item(r.postingId(), r.title(), r.company(), r.expiresAt(), expired(r.expiresAt(), today), "AI_ONLY", 0, 0,
				r.aiJobId(), r.aiFeature(), r.updatedAt());
	}

	private static boolean expired(LocalDate expiresAt, LocalDate today) {
		return expiresAt != null && expiresAt.isBefore(today);
	}

	/** 화면과 같이 이모지도 한 글자로 센다. */
	private static int length(String text) {
		return text.codePointCount(0, text.length());
	}

	private static ApiException invalid(String message) {
		return new ApiException(HttpStatus.BAD_REQUEST, "COVER_LETTER_INVALID", message);
	}

	private static ApiException postingNotFound() {
		return ApiException.notFound("POSTING_NOT_FOUND", "공고를 찾을 수 없어요.");
	}

}
