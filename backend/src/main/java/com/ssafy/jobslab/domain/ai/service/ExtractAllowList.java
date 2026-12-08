package com.ssafy.jobslab.domain.ai.service;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.List;

import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

/**
 * extract-v6 후처리가 쓰는 기술 이름 허용 목록 ({@value #RESOURCE}). 한 줄에 이름 하나, # 로 시작하는 줄과 빈 줄은 무시한다.
 * 파이썬 평가(data/scripts/tune_extract.py)가 같은 파일을 읽으므로 측정한 시스템과 운영이 같다. 출처는 파일 머리말과 05 문서 3.4.
 */
@Component
public class ExtractAllowList {

	static final String RESOURCE = "ai/extract-allowlist-v1.txt";

	private final List<String> names;

	public ExtractAllowList() {
		this.names = load();
	}

	public List<String> names() {
		return names;
	}

	static List<String> load() {
		try (InputStream in = new ClassPathResource(RESOURCE).getInputStream()) {
			return parse(new String(in.readAllBytes(), StandardCharsets.UTF_8));
		} catch (IOException e) {
			throw new UncheckedIOException("허용 목록을 읽지 못했다: " + RESOURCE, e);
		}
	}

	static List<String> parse(String text) {
		return text.lines().map(String::strip).filter(l -> !l.isEmpty() && !l.startsWith("#")).distinct().toList();
	}

}
