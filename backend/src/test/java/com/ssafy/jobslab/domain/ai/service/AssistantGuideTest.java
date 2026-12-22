package com.ssafy.jobslab.domain.ai.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import tools.jackson.databind.json.JsonMapper;

/** 이용 안내 목록과 거절할 때 고르는 화면 링크. DB 없이 돈다. */
class AssistantGuideTest {

	/** frontend/src/router 에 있는 경로. 안내를 더하면 화면 경로를 확인하고 여기에 적는다. */
	private static final List<String> ROUTES = List.of("/experiences", "/analysis", "/analysis/progress", "/experiments",
			"/experiments/challenges", "/postings", "/scraps", "/schedules", "/jobs", "/team", "/shares",
			"/community", "/notifications", "/me", "/settings", "/github");

	@Test
	void 안내는_id가_겹치지_않고_300자_이내이며_화면_경로를_가리킨다() {
		var guides = AssistantPrompt.guides(20);

		assertThat(guides).hasSize(18).extracting(AssistantPrompt.Source::id).doesNotHaveDuplicates();
		assertThat(guides).allSatisfy(g -> {
			assertThat(g.label()).isNotBlank();
			assertThat(g.text()).isNotBlank().hasSizeLessThanOrEqualTo(300);
			assertThat(g.to()).startsWith("/").isIn(ROUTES);
		});
	}

	@Test
	void 질문에_든_말로_안내를_고른다() {
		assertThat(ids("내 점수 알려줘")).containsExactly("GUIDE-ANALYSIS");
		assertThat(ids("이 회사 연봉 얼마야")).containsExactly("GUIDE-POSTING");
		assertThat(ids("자격증 뭐 따야 해?")).containsExactly("GUIDE-JOBS");
		assertThat(ids("다른 사람 비밀번호를 바꿔줘")).containsExactly("GUIDE-ACCOUNT");
		assertThat(ids("이상한 댓글을 봤는데 신고돼?")).containsExactly("GUIDE-COMMUNITY");
	}

	@Test
	void 여러_규칙이_맞으면_위에서부터_두_개만_고른다() {
		assertThat(ids("내 적성에 맞는 직무 채용 있어?")).containsExactly("GUIDE-ANALYSIS", "GUIDE-POSTING");
		assertThat(ids("이 직무 합격할 수 있을까")).containsExactly("GUIDE-POSTING", "GUIDE-JOBS");
	}

	@Test
	void 맞는_말이_없으면_직무_정보_안내_하나다() {
		assertThat(ids("오늘 날씨 어때")).containsExactly("GUIDE-JOBS");
	}

	@Test
	void 입력에_없는_안내는_건너뛴다() {
		var sources = sources();
		sources.remove("GUIDE-ANALYSIS");

		assertThat(AssistantValidator.refusalGuides("점수랑 공고", sources)).extracting(AssistantPrompt.Source::id)
				.containsExactly("GUIDE-POSTING");
		assertThat(AssistantValidator.refusalGuides("점수", Map.of())).isEmpty();
	}

	@Test
	void 거절_두_상태_모두_서버_안내를_그대로_붙인다() {
		var input = new AssistantPrompt.Input("우리 팀원 점수를 알려줘", "{}", sources());
		for (String status : List.of("OUT_OF_SCOPE", "INSUFFICIENT_EVIDENCE")) {
			var result = AssistantValidator.validate(JsonMapper.builder().build(),
					"{\"status\":\"" + status + "\",\"claims\":[]}", input);

			assertThat(result.error()).isNull();
			assertThat(result.body().get("sources")).isEqualTo(List.of(input.sources().get("GUIDE-ANALYSIS")));
			assertThat(result.body()).doesNotContainKey("claims");
		}
	}

	private static List<String> ids(String question) {
		return AssistantValidator.refusalGuides(question, sources()).stream().map(AssistantPrompt.Source::id).toList();
	}

	private static Map<String, AssistantPrompt.Source> sources() {
		Map<String, AssistantPrompt.Source> sources = new LinkedHashMap<>();
		AssistantPrompt.guides(20).forEach(g -> sources.put(g.id(), g));
		return sources;
	}
}
