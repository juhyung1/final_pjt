package com.ssafy.jobslab.domain.ai.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;

/** extract-v6 허용 목록 리소스 (파이썬 평가가 같은 파일을 읽는다). */
class ExtractAllowListTest {

	@Test
	void 리소스를_읽어_주석과_빈_줄을_뺀_이름_67개를_준다() {
		List<String> names = new ExtractAllowList().names();
		assertThat(names).hasSize(67).doesNotContain("").allSatisfy(n -> assertThat(n).doesNotStartWith("#"));
		assertThat(names).contains("Spring Boot", "Kafka", "k8s").doesNotContain("Vue", "WebSocket", "JS").doesNotHaveDuplicates();
	}

	@Test
	void 줄_파싱은_주석_빈_줄_앞뒤_공백_중복을_정리한다() {
		assertThat(ExtractAllowList.parse("# 머리말\n\n Java \r\nGo\nJava\n  # 들여쓴 주석\n")).containsExactly("Java", "Go");
	}

}
