package com.ssafy.jobslab.domain.ai.service;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * 글에 기술 이름이 나오는지 찾는 도우미 (자소서 초안이 인용한 경험에 없는 공고 기술을 쓴 문단을 찾을 때 쓴다).
 * <ul>
 * <li>대소문자는 가리지 않고, 연속 공백은 한 칸으로 본다.</li>
 * <li>이름에 영문·숫자가 있으면 찾은 자리의 바로 앞뒤 글자가 영문·숫자가 아닐 때만 인정한다 (Java 는 JavaScript 에, Go 는 Google 에 들어 있지
 * 않다). 뒤에 한글 조사가 붙는 것("Node.js와")은 인정한다.</li>
 * <li>영문·숫자가 없는 이름(한글)은 들어 있기만 하면 인정한다.</li>
 * </ul>
 */
final class SkillMentions {

	private SkillMentions() {
	}

	static boolean mentions(String text, String term) {
		return indexOf(text, term) >= 0;
	}

	/** 기술 이름이 처음 나오는 자리(정규화한 글 기준). 없으면 -1. */
	static int indexOf(String text, String term) {
		if (text == null || term == null || term.isBlank()) {
			return -1;
		}
		String haystack = normalize(text);
		String needle = normalize(term);
		boolean boundary = needle.chars().anyMatch(SkillMentions::isAsciiAlnum);
		int from = 0;
		while (true) {
			int at = haystack.indexOf(needle, from);
			if (at < 0) {
				return -1;
			}
			int end = at + needle.length();
			if (!boundary || (at == 0 || !isAsciiAlnum(haystack.charAt(at - 1)))
					&& (end == haystack.length() || !isAsciiAlnum(haystack.charAt(end)))) {
				return at;
			}
			from = at + 1;
		}
	}

	static boolean mentionsAny(String text, Collection<String> terms) {
		return terms.stream().anyMatch(t -> mentions(text, t));
	}

	/**
	 * 문단 글에 나오지만 인용한 경험 글에는 나오지 않는 기술 이름. skillTerms 는 기술 이름 → 그 이름과 별칭 목록이고, 이름과 별칭 중 하나라도
	 * 글에 있으면 그 기술이 나온 것으로 본다. 돌려주는 이름은 skillTerms 의 키이고 문단에 처음 나온 순서·중복 없이다.
	 */
	static List<String> unsupported(String paragraph, List<String> experienceTexts, Map<String, List<String>> skillTerms) {
		record Hit(int at, String name) {
		}
		List<Hit> hits = new ArrayList<>();
		for (Map.Entry<String, List<String>> e : skillTerms.entrySet()) {
			int first = -1;
			for (String term : e.getValue()) {
				int at = indexOf(paragraph, term);
				if (at >= 0) {
					first = first < 0 ? at : Math.min(first, at);
				}
			}
			if (first >= 0 && experienceTexts.stream().noneMatch(t -> mentionsAny(t, e.getValue()))) {
				hits.add(new Hit(first, e.getKey()));
			}
		}
		return hits.stream().sorted(java.util.Comparator.comparingInt(Hit::at)).map(Hit::name).distinct().toList();
	}

	private static String normalize(String s) {
		return s.toLowerCase(Locale.ROOT).replaceAll("\\s+", " ").strip();
	}

	private static boolean isAsciiAlnum(int c) {
		return c >= '0' && c <= '9' || c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z';
	}

}
