package com.ssafy.jobslab.domain.ai.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.junit.jupiter.api.Test;

import com.ssafy.jobslab.domain.ai.service.ExtractPostProcessor.SkillLookup;
import com.ssafy.jobslab.domain.ai.service.ExtractPostProcessor.SkillRef;

/** extract-v6 후처리 (DB 없이): 허용 목록 이름을 UNSPECIFIED 로 더하는 규칙. */
class ExtractPostProcessorTest {

	static final String BODY = """
			[담당 업무]
			- Kafka 기반 파이프라인을 운영합니다
			[자격 요건]
			- Java와 Spring Boot 기반 서버 개발 경험
			- JavaScript 또는 JS 경험
			[우대 사항]
			- Google Cloud, Go 경험
			- Kafka 운영 경험""";

	static final Set<Long> COMPETENCIES = Set.of(1L, 2L);

	/** 가짜 기술 사전: JS 는 JavaScript(id 3)의 별칭, Rust·Unknown 은 사전에 없음. */
	static final SkillLookup LOOKUP = name -> switch (name.toLowerCase()) {
		case "java" -> Optional.of(new SkillRef(1, 1L));
		case "spring boot" -> Optional.of(new SkillRef(2, 1L));
		case "javascript", "js" -> Optional.of(new SkillRef(3, 2L));
		case "kafka" -> Optional.of(new SkillRef(4, 2L));
		case "go" -> Optional.of(new SkillRef(5, 1L));
		case "spring" -> Optional.of(new SkillRef(6, 99L)); // 응답에 쓸 수 없는 역량
		default -> Optional.empty();
	};

	static ValidationResult ai(String... skills) {
		List<Map<String, Object>> items = new ArrayList<>();
		for (String skill : skills) {
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("competencyId", 1L);
			m.put("skill", skill);
			m.put("requirementType", "REQUIRED");
			m.put("quote", "x");
			m.put("quoteStart", 0);
			m.put("quoteEnd", 1);
			items.add(m);
		}
		Map<String, Object> body = new LinkedHashMap<>();
		body.put("postingId", 1L);
		body.put("requirements", items);
		body.put("droppedCount", 0);
		body.put("promptVersion", ExtractPrompt.VERSION);
		return new ValidationResult(body, null);
	}

	@SuppressWarnings("unchecked")
	static List<Map<String, Object>> items(ValidationResult r) {
		return (List<Map<String, Object>>) r.body().get("requirements");
	}

	static List<String> names(ValidationResult r) {
		return items(r).stream().map(i -> (String) i.get("skill")).toList();
	}

	static ValidationResult run(ValidationResult in, String... allow) {
		return ExtractPostProcessor.addAllowListItems(in, BODY, List.of(allow), COMPETENCIES, LOOKUP);
	}

	@Test
	void AI가_뽑지_않은_허용_이름을_UNSPECIFIED로_더하고_AI_항목은_그대로_둔다() {
		ValidationResult out = run(ai("Spring Boot"), "Kafka", "Java", "Rust");
		assertThat(names(out)).containsExactly("Spring Boot", "Kafka", "Java"); // Rust 는 허용 목록에 있어도 본문에 없다
		Map<String, Object> first = items(out).get(0);
		assertThat(first.get("requirementType")).isEqualTo("REQUIRED");
		Map<String, Object> kafka = items(out).get(1);
		assertThat(kafka.get("requirementType")).isEqualTo("UNSPECIFIED");
		assertThat(kafka.get("competencyId")).isEqualTo(2L);
		assertThat(out.body().get("droppedCount")).isEqualTo(0);
		assertThat(out.body().get("promptVersion")).isEqualTo("extract-v6");
	}

	@Test
	void 인용은_그_이름이_처음_나오는_본문_한_줄이고_위치가_맞다() {
		Map<String, Object> kafka = items(run(ai(), "Kafka")).get(0);
		assertThat(kafka.get("quote")).isEqualTo("- Kafka 기반 파이프라인을 운영합니다");
		int start = (int) kafka.get("quoteStart");
		int end = (int) kafka.get("quoteEnd");
		assertThat(BODY.substring(start, end)).isEqualTo(kafka.get("quote"));
		assertThat(start).isEqualTo(BODY.indexOf("- Kafka 기반"));
	}

	@Test
	void AI가_이미_뽑은_기술은_별칭_표기_대소문자가_달라도_다시_더하지_않는다() {
		// JS 는 JavaScript 와 같은 기술(id 3), kafka 는 대소문자만 다르다
		ValidationResult out = run(ai("JS", "kafka"), "JavaScript", "Kafka", "Java");
		assertThat(names(out)).containsExactly("JS", "kafka", "Java");
	}

	@Test
	void 허용_목록_안에서도_같은_기술은_한_번만_더한다() {
		ValidationResult out = run(ai(), "JS", "JavaScript", "Kafka", "KAFKA");
		assertThat(names(out)).containsExactly("JS", "Kafka");
	}

	@Test
	void 이름이_더_긴_다른_기술로_이어지면_더하지_않는다() {
		// 본문에는 JavaScript 와 Google 이 있다 (Java 는 별도 줄에도 있어 더해지지만 Go 는 "Go 경험"으로 한 단어)
		String body = "스택\nJavaScript 경험\nGoogle Cloud 경험";
		ValidationResult out = ExtractPostProcessor.addAllowListItems(ai(), body, List.of("Java", "Go"), COMPETENCIES,
				LOOKUP);
		assertThat(names(out)).isEmpty();
	}

	@Test
	void 사전에_없거나_쓸_수_없는_역량의_이름은_건너뛴다() {
		// Spring 은 본문에 한 단어로 있지만 역량 99 는 응답에 쓸 수 없고, Terraform 은 사전에 없다
		String body = "Spring Boot, Terraform 경험";
		ValidationResult out = ExtractPostProcessor.addAllowListItems(ai(), body, List.of("Spring", "Terraform"),
				COMPETENCIES, LOOKUP);
		assertThat(names(out)).isEmpty();
	}

	@Test
	void 인용_한도를_넘는_긴_줄에만_있는_이름은_건너뛴다() {
		String body = "Kafka " + "가".repeat(ExtractValidator.MAX_QUOTE);
		assertThat(names(ExtractPostProcessor.addAllowListItems(ai(), body, List.of("Kafka"), COMPETENCIES, LOOKUP)))
				.isEmpty();
	}

	@Test
	void 더한_항목만_빼면_AI_항목은_남고_다시_더하면_지금_사전을_따른다() {
		ValidationResult stored = run(ai("Spring Boot"), "Kafka", "Java");
		assertThat(names(stored)).containsExactly("Spring Boot", "Kafka", "Java");
		assertThat(items(stored).get(1).get("source")).isEqualTo("allowlist");
		assertThat(items(stored).get(0)).doesNotContainKey("source");

		ValidationResult stripped = ExtractPostProcessor.withoutAdded(stored);
		assertThat(names(stripped)).containsExactly("Spring Boot");
		// 사전에서 Kafka 가 빠졌다고 보면 다시 더할 때 Java 만 더해진다
		SkillLookup noKafka = name -> name.equals("Kafka") ? Optional.empty() : LOOKUP.find(name);
		ValidationResult again = ExtractPostProcessor.addAllowListItems(stripped, BODY, List.of("Kafka", "Java"),
				COMPETENCIES, noKafka);
		assertThat(names(again)).containsExactly("Spring Boot", "Java");
	}

	@Test
	void 검증에_실패한_결과는_그대로_돌려준다() {
		ValidationResult fail = ValidationResult.fail("NO_VALID_REQUIREMENT");
		assertThat(run(fail, "Kafka")).isSameAs(fail);
	}

}
