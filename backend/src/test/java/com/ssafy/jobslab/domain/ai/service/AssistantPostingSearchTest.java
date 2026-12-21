package com.ssafy.jobslab.domain.ai.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;

import com.ssafy.jobslab.domain.ai.mapper.AssistantPostingMapper.SkillTermRow;
import com.ssafy.jobslab.domain.ai.service.AssistantPostingSearch.SkillHit;

/** 질문에서 기술·회사를 찾는 규칙. DB 없이 돈다. */
class AssistantPostingSearchTest {

	private static final List<SkillTermRow> TERMS = List.of(
			new SkillTermRow(1, "Kafka", "Kafka"), new SkillTermRow(1, "Kafka", "카프카"),
			new SkillTermRow(2, "Java", "Java"), new SkillTermRow(2, "Java", "자바"),
			new SkillTermRow(3, "JavaScript", "JavaScript"), new SkillTermRow(3, "JavaScript", "자바스크립트"),
			new SkillTermRow(4, "C", "C"), new SkillTermRow(5, "R", "R"),
			new SkillTermRow(6, "Go", "Go"), new SkillTermRow(6, "Go", "고랭"),
			new SkillTermRow(7, "C++", "C++"), new SkillTermRow(8, "Vue", "Vue"), new SkillTermRow(8, "Vue", "뷰"),
			new SkillTermRow(9, "Spring", "Spring"), new SkillTermRow(9, "Spring", "스프링"),
			new SkillTermRow(10, "Spring Boot", "Spring Boot"), new SkillTermRow(10, "Spring Boot", "스프링부트"),
			new SkillTermRow(11, "Redis", "Redis"), new SkillTermRow(12, "데이터 분석", "데이터 분석"));

	private static List<String> names(String question, String... excluded) {
		return AssistantPostingSearch.matchSkills(question, TERMS, List.of(excluded)).stream().map(SkillHit::name).toList();
	}

	@Test
	void 별칭으로도_찾는다() {
		assertThat(names("카프카를 요구하는 공고가 몇 개야?")).containsExactly("Kafka");
		assertThat(names("자바스크립트 공고")).containsExactly("JavaScript");
	}

	@Test
	void 대소문자와_공백은_가리지_않는다() {
		assertThat(names("KAFKA 쓰는 회사")).containsExactly("Kafka");
		assertThat(names("kafka 공고")).containsExactly("Kafka");
		assertThat(names("springboot 공고")).containsExactly("Spring Boot");
		assertThat(names("Spring   Boot 공고")).containsExactly("Spring Boot");
		assertThat(names("스프링 부트 공고")).containsExactly("Spring Boot");
	}

	@Test
	void 가장_긴_이름을_고르고_겹치는_짧은_이름은_버린다() {
		assertThat(names("JavaScript 공고")).containsExactly("JavaScript");
		assertThat(names("자바스크립트 공고")).containsExactly("JavaScript");
		assertThat(names("Spring Boot 공고")).containsExactly("Spring Boot");
		assertThat(names("Java와 JavaScript 공고")).containsExactly("Java", "JavaScript");
	}

	@Test
	void 짧은_영문_이름은_앞뒤가_영문_숫자가_아닐_때만_인정한다() {
		assertThat(names("C 언어 공고")).containsExactly("C");
		assertThat(names("R을 요구하는 공고")).containsExactly("R");
		assertThat(names("Go로 만든 서비스")).containsExactly("Go");
		assertThat(names("Google 공고")).isEmpty();
		assertThat(names("CSS 공고")).isEmpty();
		assertThat(names("Raspberry 공고")).isEmpty();
		// C++ 의 C 는 C 가 아니다
		assertThat(names("C++ 공고")).containsExactly("C++");
		assertThat(names("C 와 C++ 공고")).containsExactly("C", "C++");
	}

	@Test
	void 한글_이름은_단어_앞에서_시작할_때만_인정하고_한_글자는_보지_않는다() {
		assertThat(names("코드 리뷰 경험을 어디에 기록해?")).isEmpty();
		assertThat(names("뷰 공고")).isEmpty();
		assertThat(names("스프링을 요구하는 공고")).containsExactly("Spring");
		assertThat(names("고랭 공고")).containsExactly("Go");
	}

	@Test
	void 기술은_최대_두_개이고_질문에_나온_순서다() {
		assertThat(names("Kafka, Redis, Java 중 뭐가 많아?")).hasSize(2);
		assertThat(names("Redis 와 Kafka 공고")).containsExactly("Redis", "Kafka");
	}

	@Test
	void 같은_기술의_이름과_별칭이_함께_나와도_한_번만_센다() {
		assertThat(names("Kafka 카프카 공고")).containsExactly("Kafka");
	}

	@Test
	void 직무_이름과_겹치는_기술_이름은_기술로_보지_않는다() {
		assertThat(names("데이터 분석가 공고가 몇 개야?", "데이터 분석가")).isEmpty();
		assertThat(names("데이터 분석 공고가 몇 개야?")).containsExactly("데이터 분석");
	}

	@Test
	void 회사는_가장_긴_이름_하나만_찾는다() {
		var companies = List.of("카카오", "카카오뱅크", "토스", "라인", "Toss", "가");
		assertThat(AssistantPostingSearch.matchCompany("카카오뱅크 공고 알려줘", companies)).isEqualTo("카카오뱅크");
		assertThat(AssistantPostingSearch.matchCompany("토스에서 채용 중인 공고", companies)).isEqualTo("토스");
		assertThat(AssistantPostingSearch.matchCompany("toss 공고", companies)).isEqualTo("Toss");
		assertThat(AssistantPostingSearch.matchCompany("라인 공고", companies)).isEqualTo("라인");
	}

	@Test
	void 회사_이름이_다른_말_속에_있거나_한_글자면_찾지_않는다() {
		var companies = List.of("라인", "Toss", "가");
		assertThat(AssistantPostingSearch.matchCompany("데이터 파이프라인 공고", companies)).isNull();
		assertThat(AssistantPostingSearch.matchCompany("Tossing 공고", companies)).isNull();
		assertThat(AssistantPostingSearch.matchCompany("가능한 공고", companies)).isNull();
	}

	@Test
	void 공고_말이_있는지_공백을_빼고_본다() {
		assertThat(AssistantPostingSearch.mentionsPosting("백엔드는 몇 개 있어?")).isTrue();
		assertThat(AssistantPostingSearch.mentionsPosting("채용 중인 곳")).isTrue();
		assertThat(AssistantPostingSearch.mentionsPosting("경험은 어디에 기록하나요")).isTrue();
		assertThat(AssistantPostingSearch.mentionsPosting("경험 기록 방법")).isFalse();
	}
}
