package com.ssafy.jobslab.domain.ai.service;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** 공고 추출 인용 찾기 (DB 없이). 조정용 20건에서 나온 모양을 그대로 옮겼다. */
class ExtractValidatorTest {

	static final String BODY = """
			토스가 사용하는 기술

			코어: React, TypeScript, Next.js
			상태 관리: React-Query, Jotai
			이런 분이면 더 좋아요
			- OAuth 2.0, OpenID Connect 경험""";

	@Test
	void 섹션_제목_줄을_붙인_인용은_기술이_든_줄로_찾는다() {
		String quote = "토스가 사용하는 기술\n\n상태 관리: React-Query, Jotai";
		int[] span = ExtractValidator.locateQuote(BODY, quote, "Jotai");
		assertThat(BODY.substring(span[0], span[1])).isEqualTo("상태 관리: React-Query, Jotai");
	}

	@Test
	void 기술이_없는_여러_줄_인용은_가장_긴_줄로_찾는다() {
		// 두 줄이 본문에서 떨어져 있어 통째로는 못 찾는다
		int[] span = ExtractValidator.locateQuote(BODY, "토스가 사용하는 기술\n상태 관리: React-Query, Jotai", null);
		assertThat(BODY.substring(span[0], span[1])).isEqualTo("상태 관리: React-Query, Jotai");
		assertThat(ExtractValidator.locateQuote(BODY, "없는 줄\n또 없는 줄", null)).isNull();
	}

	@Test
	void 기술_이름이_든_줄은_인용_뒤를_먼저_고르고_표기_차이를_무시한다() {
		int heading = BODY.indexOf("이런 분이면");
		int[] span = ExtractValidator.lineWithName(BODY, "OpenID Connect", heading);
		assertThat(BODY.substring(span[0], span[1])).isEqualTo("- OAuth 2.0, OpenID Connect 경험");
		int[] nextJs = ExtractValidator.lineWithName(BODY, "NextJS", 0);
		assertThat(BODY.substring(nextJs[0], nextJs[1])).isEqualTo("코어: React, TypeScript, Next.js");
		assertThat(ExtractValidator.lineWithName(BODY, "Kotlin", 0)).isNull();
		assertThat(ExtractValidator.containsName("Next.js 경험", "nextjs")).isTrue();
	}

	@Test
	void 이름이_더_긴_다른_기술은_같은_기술로_보지_않는다() {
		String body = "기술 스택\nJavaScript 경험\nJava 경험\nGoogle Cloud, Go";
		int[] java = ExtractValidator.lineWithName(body, "Java", 0);
		assertThat(body.substring(java[0], java[1])).isEqualTo("Java 경험");
		int[] go = ExtractValidator.lineWithName(body, "Go", 0);
		assertThat(body.substring(go[0], go[1])).isEqualTo("Google Cloud, Go");
		assertThat(ExtractValidator.containsName("Google Cloud", "Go")).isFalse();
		assertThat(ExtractValidator.containsName("Java를 써 봤다", "Java")).isTrue();
		assertThat(ExtractValidator.containsName("상태 관리: React-Query", "React")).isTrue();
	}

}
