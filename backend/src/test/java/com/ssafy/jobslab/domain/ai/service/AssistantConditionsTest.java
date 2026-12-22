package com.ssafy.jobslab.domain.ai.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

import com.ssafy.jobslab.domain.ai.mapper.AssistantPostingMapper.SkillTermRow;
import com.ssafy.jobslab.domain.job.dto.JobRoleRow;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** 이어 묻는 질문이 앞 질문의 조건만 이어받는 규칙. DB 와 AI 없이 돈다. */
class AssistantConditionsTest {

	private static final String OPEN = "지원할 수 있는 공개 공고 중 ";
	private static final String NEWCOMER = "신입이 지원할 수 있는(경력 무관 포함) 공개 공고 중 ";

	private static final AssistantConditions.Dictionary NAMES = new AssistantConditions.Dictionary(
			List.of(term(1, "Kafka", "Kafka"), term(1, "Kafka", "카프카"), term(2, "React", "React"), term(2, "React", "리액트"),
					term(3, "Redis", "Redis"), term(4, "R", "R")),
			List.of("토스", "카카오"), List.of(role(1, "백엔드"), role(2, "프론트엔드"), role(3, "데이터 엔지니어링"), role(4, "QA")));

	@ParameterizedTest(name = "{0} → {1}")
	@CsvSource(delimiter = '|', textBlock = """
			Kafka 공고 몇 개야?              | React는?                 | 요구 기술이 React인 공고
			Kafka 공고 몇 개야?              | 그럼 리액트는 몇 개야?       | 요구 기술이 React인 공고
			Kafka를 요구하는 공고가 몇 개야?     | 백엔드는 몇 개야?           | 백엔드 직무에서 요구 기술이 Kafka인 공고
			Kafka 공고 몇 개야?              | 그중 필수는 몇 개야?         | 요구 기술이 Kafka인 공고
			프론트엔드 공고는 지금 몇 개 열려 있어? | 백엔드는?                 | 백엔드 직무 공고
			토스에서 지금 채용 중인 공고 알려줘    | 카카오는?                 | 카카오의 공고
			토스에서 지금 채용 중인 공고 알려줘    | React는?                 | 요구 기술이 React인 공고
			토스에서 지금 채용 중인 공고 알려줘    | 백엔드는?                 | 백엔드 직무 공고
			Kafka 공고 몇 개야?              | 토스는?                  | 토스의 공고
			백엔드 Kafka 공고 몇 개야?         | 토스는?                  | 토스의 공고
			""")
	void 말하지_않은_조건만_앞_질문에서_이어받는다(String before, String question, String expected) {
		assertThat(carried(question, before)).isEqualTo(OPEN + expected);
	}

	@ParameterizedTest(name = "{0} → {1}")
	@CsvSource(delimiter = '|', textBlock = """
			Kafka 공고 몇 개야?        | 신입은?                | 요구 기술이 Kafka인 공고
			Kafka 공고 몇 개야?        | 신입 공고는 몇 개야?      | 요구 기술이 Kafka인 공고
			토스 공고 알려줘            | 신입도 지원할 수 있어?     | 토스의 공고
			신입 Kafka 공고 몇 개야?    | React는?              | 요구 기술이 React인 공고
			신입 백엔드 공고 몇 개야?     | 프론트엔드는 몇 개야?     | 프론트엔드 직무 공고
			""")
	void 경력_조건도_이어받는다(String before, String question, String expected) {
		assertThat(carried(question, before)).isEqualTo(NEWCOMER + expected);
	}

	@Test
	void 앞_질문_세_개의_조건을_차례로_쌓고_같은_종류는_나중_말을_따른다() {
		assertThat(carried("백엔드는?", "Kafka 공고 몇 개야?", "React는?", "신입은?"))
				.isEqualTo(NEWCOMER + "백엔드 직무에서 요구 기술이 React인 공고");
		assertThat(carried("경력 무관은?", "Kafka 공고 몇 개야?", "신입은?")).isEqualTo(OPEN + "요구 기술이 Kafka인 공고");
	}

	@Test
	void 중간에_주제가_바뀌면_그_앞의_조건은_잊는다() {
		assertThat(carried("신입은?", "Kafka 공고 몇 개야?", "비밀번호는 어떻게 바꿔?")).isNull();
		assertThat(carried("신입은?", "Kafka 공고 몇 개야?", "토스 공고 알려줘")).isEqualTo(NEWCOMER + "토스의 공고");
	}

	@ParameterizedTest
	@ValueSource(strings = { "비밀번호는 어떻게 바꿔?", "그럼 챌린지는 어떻게 참여해?", "AI 한도는 얼마야?", "한도는?", "React 공고 몇 개야?", "토스 채용 공고 알려줘",
			"백엔드 공고는 몇 개야?", "백엔드 개발자는 무슨 일을 해?", "프론트엔드가 하는 일은?", "React가 뭐야? 배우기 어려워?", "알림은 어디서 봐?", "로그 중에 오류는?",
			"백엔드가 뭐야?", "React는 뭐야?", "카프카가 무엇인가요?", "그럼 신입이 뭐야?", "안녕", "내 점수는?", "개인 기록은?", "거기 내가 붙을 수 있을까?", "그 회사 합격할 수 있어?" })
	void 새_질문에는_앞_조건을_붙이지_않는다(String question) {
		AssistantConditions alone = AssistantConditions.resolve(List.of(), question, NAMES);
		assertThat(AssistantConditions.resolve(List.of("신입 백엔드 Kafka 공고 몇 개야?"), question, NAMES)).isEqualTo(alone);
		assertThat(alone.describe()).isEmpty();
	}

	@Test
	void 직무_설명을_이어_물으면_직무만_이어받는다() {
		assertThat(carried("필요한 역량은 뭐야?", "백엔드 개발자는 무슨 일을 해?")).isEqualTo("백엔드 직무");
		assertThat(carried("하는 일은 뭐야?", "신입 백엔드 Kafka 공고 몇 개야?")).isEqualTo("백엔드 직무");
		assertThat(carried("필요한 역량은 뭐야?", "Kafka 공고 몇 개야?")).isNull();
	}

	@Test
	void 뜻을_물은_뒤에는_그_앞의_공고_조건을_잊는다() {
		assertThat(carried("필요한 역량은 뭐야?", "Kafka 공고 몇 개야?", "백엔드가 뭐야?")).isEqualTo("백엔드 직무");
		assertThat(carried("그중 백엔드는 뭐야?", "Kafka 공고 몇 개야?")).isEqualTo(OPEN + "백엔드 직무에서 요구 기술이 Kafka인 공고");
	}

	@Test
	void 앞_질문이_없으면_이어받지_않는다() {
		assertThat(carried("React는?")).isNull();
		assertThat(carried("그중 신입은?")).isNull();
	}

	/** 평가(experiments/assistant_eval)에 쓴 질문 글이 서버가 AI 에 보내는 글과 같은지 본다. */
	@Test
	void 평가_문항의_질문_글과_같다() throws IOException {
		Path file = Path.of("..", "experiments", "assistant_eval", "cases_followup.json");
		assumeTrue(Files.exists(file), "평가 자료가 없다");
		int checked = 0;
		for (JsonNode item : JsonMapper.builder().build().readTree(Files.readString(file))) {
			if (!"followup".equals(item.path("split").asString())) {
				continue;
			}
			List<String> previous = item.path("previous").valueStream().map(JsonNode::asString).toList();
			String question = item.path("user_question").asString();
			String asked = AssistantPrompt.asked(question, AssistantConditions.resolve(previous, question, NAMES));
			assertThat(asked).as(item.path("id").asString()).isEqualTo(item.path("question").asString());
			checked++;
		}
		assertThat(checked).isEqualTo(10);
	}

	@Test
	void 긴_입력도_바로_끝난다() {
		assertThat(carried("이야인가요는이".repeat(70) + "뷁", "Kafka 공고 몇 개야?")).isNull();
	}

	/** 앞 질문(오래된 것부터) 뒤에 question 을 물었을 때 AI 에 덧붙는 조건. 없으면 null. */
	private static String carried(String question, String... previous) {
		return AssistantConditions.resolve(List.of(previous), question, NAMES).describe().orElse(null);
	}

	private static SkillTermRow term(long id, String name, String term) {
		return new SkillTermRow(id, name, term);
	}

	private static JobRoleRow role(long id, String name) {
		return new JobRoleRow(id, name, null, null);
	}
}
