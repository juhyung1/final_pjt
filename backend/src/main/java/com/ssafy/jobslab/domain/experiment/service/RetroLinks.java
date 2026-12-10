package com.ssafy.jobslab.domain.experiment.service;

import java.util.List;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * 회고 결과물 링크 목록과 retrospective.output_links(TEXT, JSON 배열 글자) 사이의 변환.
 * output_links 가 NULL 인 옛 행(링크를 하나만 저장하던 때)은 output_link 한 개짜리 목록으로 읽는다(읽을 때 대체).
 */
final class RetroLinks {

	private static final JsonMapper MAPPER = JsonMapper.builder().build();
	private static final TypeReference<List<String>> LIST = new TypeReference<>() {
	};

	private RetroLinks() {
	}

	/** 저장할 JSON 배열 글자. 링크가 없으면 null (칸을 비워 둔다). */
	static String toJson(List<String> links) {
		return links.isEmpty() ? null : MAPPER.writeValueAsString(links);
	}

	/** 저장된 링크 목록. output_links 가 없거나 깨졌으면 예전 output_link 를 쓰고, 그것도 없으면 []. */
	static List<String> read(String json, String legacyLink) {
		if (json != null && !json.isBlank()) {
			try {
				return List.copyOf(MAPPER.readValue(json, LIST));
			}
			catch (RuntimeException ex) {
				// 깨진 값이면 첫 링크 칸(output_link)으로 돌아간다. 회고 조회가 500 이 되지 않게 한다.
			}
		}
		return legacyLink == null || legacyLink.isBlank() ? List.of() : List.of(legacyLink);
	}

}
