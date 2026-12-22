package com.ssafy.jobslab.domain.schedule.service;

import java.util.regex.Pattern;

/**
 * 관심 저장이 만드는 마감 일정의 제목. 등록 공고와 실시간 공공기관 공고가 같이 쓴다. mock(scrapDeadlineTitle.js)도 같은 규칙이다.
 * "회사 공고명" 을 95자로 자르고 " 마감" 을 붙인다(제목 100자 이내).
 * 공고명에 회사 이름이 이미 있으면 앞에 붙이지 않는다. 회사 이름의 "(재)", "주식회사" 같은 법인 표기는 빼고 견준다.
 * 이름 앞뒤에 다른 글자가 바로 이어지면 다른 말로 본다("토스" 와 "토스뱅크"). 이때는 회사를 붙인다. 회사가 빠지는 것보다 겹치는 편이 낫다.
 */
final class ScrapDeadlineTitle {

	private static final int BASE_MAX = 95;
	private static final Pattern LEGAL_FORM = Pattern.compile("\\([가-힣]{1,2}\\)|[㈜㈔]|주식회사|유한회사|재단법인|사단법인");

	private ScrapDeadlineTitle() {
	}

	static String of(String company, String postingTitle) {
		String base = mentions(postingTitle, company) ? postingTitle.strip() : company + " " + postingTitle;
		return (base.length() > BASE_MAX ? base.substring(0, BASE_MAX) : base) + " 마감";
	}

	private static boolean mentions(String postingTitle, String company) {
		String name = LEGAL_FORM.matcher(company).replaceAll(" ").strip();
		if (name.isEmpty()) {
			return false;
		}
		return Pattern.compile("(?<![\\p{L}\\p{N}])" + Pattern.quote(name) + "(?![\\p{L}\\p{N}])", Pattern.CASE_INSENSITIVE)
				.matcher(postingTitle).find();
	}

}
