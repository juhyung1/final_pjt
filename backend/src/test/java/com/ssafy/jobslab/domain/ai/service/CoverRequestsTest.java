package com.ssafy.jobslab.domain.ai.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Arrays;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.CoverAnswer;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.CoverQuestion;
import com.ssafy.jobslab.global.error.ApiException;

import tools.jackson.databind.json.JsonMapper;

/** S-35 자소서 요청의 고른 경험(experienceIds) 검사·해시·저장 모양. DB 없이 돈다. */
class CoverRequestsTest {

	final tools.jackson.databind.ObjectMapper om = JsonMapper.builder().build();
	final List<CoverQuestion> questions = List.of(new CoverQuestion("지원 동기를 쓰세요", 200, null));

	@Test
	void experienceIds가_null이면_해시가_예전과_같다() {
		String legacy = AiJobRunner.sha256(om.writeValueAsString(questions));
		assertThat(CoverRequests.hash(om, questions)).isEqualTo(legacy);
		assertThat(CoverRequests.hash(om, questions, null)).isEqualTo(legacy);
	}

	@Test
	void 목록이_있으면_해시에_들어가고_정렬과_중복에_상관없다() {
		String none = CoverRequests.hash(om, questions, null);
		String ab = CoverRequests.hash(om, questions, CoverRequests.normalizeExperienceIds(List.of(5L, 3L, 5L)));
		String ba = CoverRequests.hash(om, questions, CoverRequests.normalizeExperienceIds(List.of(3L, 5L)));
		String other = CoverRequests.hash(om, questions, CoverRequests.normalizeExperienceIds(List.of(3L)));
		String empty = CoverRequests.hash(om, questions, CoverRequests.normalizeExperienceIds(List.of()));
		assertThat(ab).isEqualTo(ba).isNotEqualTo(none).isNotEqualTo(other);
		assertThat(empty).isNotEqualTo(none);
	}

	@Test
	void 목록을_검사하고_정렬_중복제거한다() {
		assertThat(CoverRequests.normalizeExperienceIds(null)).isNull();
		assertThat(CoverRequests.normalizeExperienceIds(List.of())).isEmpty();
		assertThat(CoverRequests.normalizeExperienceIds(List.of(9L, 2L, 9L, 4L))).containsExactly(2L, 4L, 9L);
		assertThat(CoverRequests.normalizeExperienceIds(
				java.util.stream.LongStream.rangeClosed(1, 50).boxed().toList())).hasSize(50);

		List<List<Long>> bad = List.of(Arrays.asList(1L, null), List.of(0L), List.of(-1L),
				java.util.stream.LongStream.rangeClosed(1, 51).boxed().toList());
		for (List<Long> ids : bad) {
			assertThatThrownBy(() -> CoverRequests.normalizeExperienceIds(ids)).isInstanceOf(ApiException.class)
					.hasMessage("사용할 경험 목록이 올바르지 않아요.")
					.extracting(e -> ((ApiException) e).getCode()).isEqualTo("COVER_EXPERIENCES_INVALID");
		}
	}

	@Test
	void 입력은_저장하고_다시_읽으면_같고_칸이_없던_이전_입력은_null로_읽힌다() {
		String withIds = CoverRequests.payload(om, questions, List.of(3L, 5L));
		CoverRequests.Input read = CoverRequests.readInput(om, withIds);
		assertThat(read.experienceIds()).containsExactly(3L, 5L);
		assertThat(read.questions()).containsExactlyElementsOf(questions);
		assertThat(CoverRequests.readRequestHash(om, withIds))
				.isEqualTo(CoverRequests.hash(om, questions, List.of(3L, 5L)));

		String without = CoverRequests.payload(om, questions, null);
		assertThat(without).doesNotContain("experienceIds");
		assertThat(CoverRequests.readInput(om, without).experienceIds()).isNull();
		assertThat(CoverRequests.readRequestHash(om, without)).isEqualTo(CoverRequests.hash(om, questions));

		String emptyIds = CoverRequests.payload(om, questions, List.of());
		assertThat(CoverRequests.readInput(om, emptyIds).experienceIds()).isEmpty();

		String legacy = "{\"input\":{\"requestHash\":\"x\",\"questions\":[{\"question\":\"q\",\"limit\":100}]}}";
		assertThat(CoverRequests.readInput(om, legacy).experienceIds()).isNull();
	}

	static CoverQuestion withAnswers(CoverAnswer... answers) {
		return new CoverQuestion("지원 동기", 500, "저는 만들었습니다.", Arrays.asList(answers));
	}

	@Test
	void 다시_쓰기는_보완_답변을_검사하고_저장했다가_그대로_읽는다() {
		List<CoverQuestion> out = CoverRequests.normalizeRewrite(
				List.of(withAnswers(new CoverAnswer("RESULT", " 무엇으로 확인했나요? ", " 응답 시간을 쟀습니다. "))));
		assertThat(out.get(0).answers()).containsExactly(new CoverAnswer("RESULT", "무엇으로 확인했나요?", "응답 시간을 쟀습니다."));
		assertThat(CoverRequests.readInput(om, CoverRequests.payload(om, out, null)).questions()).isEqualTo(out);

		CoverAnswer ok = new CoverAnswer("RESULT", "질문", "답");
		for (CoverQuestion bad : List.of(new CoverQuestion("지원 동기", 500, "글"), withAnswers(), withAnswers((CoverAnswer) null),
				withAnswers(new CoverAnswer("SCORE", "질문", "답")), withAnswers(new CoverAnswer("RESULT", "질문", " ")),
				withAnswers(new CoverAnswer("RESULT", "질문", "가".repeat(501))), withAnswers(ok, ok))) {
			assertThatThrownBy(() -> CoverRequests.normalizeRewrite(List.of(bad))).isInstanceOf(ApiException.class)
					.extracting(e -> ((ApiException) e).getCode()).isEqualTo("COVER_ANSWERS_INVALID");
		}
	}

	@Test
	void 답변이_없는_문항은_JSON에_answers를_쓰지_않아_예전_요청_해시와_같다() {
		assertThat(om.writeValueAsString(new CoverQuestion("문항", 500, "글")))
				.isEqualTo("{\"question\":\"문항\",\"limit\":500,\"text\":\"글\"}");
	}

}
