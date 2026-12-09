package com.ssafy.jobslab.domain.ai.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

/** 자소서 초안의 "인용한 경험에 없는 공고 기술" 찾기 (DB 없이). */
class SkillMentionsTest {

	@Test
	void 대소문자를_가리지_않는다() {
		assertThat(SkillMentions.mentions("저는 NODE.JS 로 만들었습니다", "Node.js")).isTrue();
		assertThat(SkillMentions.mentions("저는 spring  boot 를 썼습니다", "Spring Boot")).isTrue();
	}

	@Test
	void 탭이나_줄바꿈으로_나뉜_이름도_한_칸_공백으로_본다() {
		assertThat(SkillMentions.mentions("저는 Spring\tBoot 를 썼습니다", "Spring Boot")).isTrue();
		assertThat(SkillMentions.mentions("저는 Spring\nBoot 를 썼습니다", "Spring Boot")).isTrue();
		assertThat(SkillMentions.mentions("저는 Spring \r\n Boot 를 썼습니다", "Spring Boot")).isTrue();
		assertThat(SkillMentions.mentions("저는 Spring Boot 를 썼습니다", "Spring\nBoot")).isTrue();
	}

	@Test
	void 영문_숫자_이름은_앞뒤가_영문_숫자면_인정하지_않는다() {
		assertThat(SkillMentions.mentions("JavaScript 를 썼습니다", "Java")).isFalse();
		assertThat(SkillMentions.mentions("Google 검색을 썼습니다", "Go")).isFalse();
		assertThat(SkillMentions.mentions("MyJava 를 썼습니다", "Java")).isFalse();
		assertThat(SkillMentions.mentions("Java8 을 썼습니다", "Java")).isFalse();
		// JavaScript 뒤에 진짜 Java 가 또 나오면 인정한다
		assertThat(SkillMentions.mentions("JavaScript 와 Java 를 썼습니다", "Java")).isTrue();
	}

	@Test
	void 한글_조사나_기호가_바로_붙어도_인정한다() {
		assertThat(SkillMentions.mentions("Node.js와 MongoDB 를 활용했습니다", "Node.js")).isTrue();
		assertThat(SkillMentions.mentions("MongoDB를 활용했습니다", "MongoDB")).isTrue();
		assertThat(SkillMentions.mentions("Go언어로 만들었습니다", "Go")).isTrue();
		assertThat(SkillMentions.mentions("C++, C# 을 썼습니다", "C++")).isTrue();
		assertThat(SkillMentions.mentions("(Docker) 환경", "docker")).isTrue();
		assertThat(SkillMentions.mentions("Go", "Go")).isTrue();
	}

	@Test
	void 한글_이름은_들어_있으면_인정한다() {
		assertThat(SkillMentions.mentions("스프링 부트로 만들었습니다", "스프링 부트")).isTrue();
		assertThat(SkillMentions.mentions("리액트", "스프링 부트")).isFalse();
		assertThat(SkillMentions.mentions(null, "Java")).isFalse();
		assertThat(SkillMentions.mentions("Java", " ")).isFalse();
	}

	@Test
	void 인용한_경험에_없는_기술만_문단에_처음_나온_순서로_중복_없이_돌려준다() {
		Map<String, List<String>> skills = new LinkedHashMap<>();
		skills.put("Docker", List.of("Docker", "도커"));
		skills.put("Node.js", List.of("Node.js", "NodeJS"));
		skills.put("TypeScript", List.of("TypeScript", "TS"));
		skills.put("Java", List.of("Java"));
		skills.put("AWS", List.of("AWS"));
		String paragraph = "Node.js와 MongoDB 로 도커 환경에서 NodeJS 서버를 만들고 JavaScript, TypeScript 도 썼습니다.";
		List<String> experiences = List.of("REST API 설계 실습", "Docker 로 배포한 팀 프로젝트");
		// Docker 는 경험 글에 있어 제외, Java 는 JavaScript 안이라 안 나온 것, AWS 는 문단에 없다
		assertThat(SkillMentions.unsupported(paragraph, experiences, skills)).containsExactly("Node.js", "TypeScript");
		// 별칭으로 경험에 있으면 그 기술도 근거 있음
		assertThat(SkillMentions.unsupported(paragraph, List.of("NodeJS 서버 실습"), skills)).containsExactly("Docker",
				"TypeScript");
	}

}
