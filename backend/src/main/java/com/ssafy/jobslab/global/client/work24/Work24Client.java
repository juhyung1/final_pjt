package com.ssafy.jobslab.global.client.work24;

import java.io.ByteArrayInputStream;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;

import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;

import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;
import org.w3c.dom.Element;
import org.w3c.dom.Node;
import org.w3c.dom.NodeList;

/**
 * 고용24 채용정보 목록 Open API 클라이언트. 응답은 XML(returnType=XML 만 지원).
 * 요청: authKey, callTp=L, returnType=XML, startPage(1부터 쪽 번호), display(쪽당 건수, 최대 100), keyword.
 * 확인 필요: 실제 응답 형식. 공개 문서 기준으로 wantedRoot > total, wanted > wantedAuthNo·company·title·region·career·regDt·closeDt·wantedInfoUrl 을 읽는다.
 * 오류는 {@code <GO24><error>…</error></GO24>} 로 온다.
 */
public class Work24Client {

	public static final int PAGE_SIZE = 100;

	private final RestClient restClient;
	private final Work24Properties properties;

	public Work24Client(RestClient.Builder builder, Work24Properties properties) {
		this.restClient = builder.build();
		this.properties = properties;
	}

	public boolean isConfigured() {
		return properties.hasKey();
	}

	/** 한 쪽의 결과. total 은 전체 건수다. */
	public record Page(int total, List<Work24Posting> items) {
	}

	/** startPage 쪽을 읽는다. 실패하면 한 번 더 시도하고, 그래도 안 되면 키 없는 메시지로 {@link Work24Exception} 을 던진다. */
	public Page fetchPage(int startPage) {
		return fetchPage(startPage, null, properties.keyword());
	}

	/** 직종코드(occupation)와 검색어를 지정해 읽는다. 둘 다 비면 조건 없이 읽는다. */
	public Page fetchPage(int startPage, String occupation, String keyword) {
		if (!isConfigured()) {
			throw new Work24Exception("고용24 인증키가 없습니다.");
		}
		RuntimeException last = null;
		for (int attempt = 0; attempt < 2; attempt++) {
			try {
				// 문자열이 아니라 바이트로 받는다: 응답 헤더에 charset 이 없으면 한글이 깨지므로 XML 선언(encoding)대로 읽게 한다.
				byte[] xml = restClient.get().uri(uri(startPage, occupation, keyword)).retrieve().body(byte[].class);
				return parse(xml);
			} catch (RuntimeException e) {
				last = e;
			}
		}
		// 예외 메시지에는 키가 든 주소가 있을 수 있어 종류만 남긴다.
		throw new Work24Exception("고용24 채용정보 호출 실패: 원인=" + last.getClass().getSimpleName());
	}

	private URI uri(int startPage, String occupation, String keyword) {
		UriComponentsBuilder b = UriComponentsBuilder.fromUriString(properties.baseUrl())
				.queryParam("authKey", "{authKey}")
				.queryParam("callTp", "L")
				.queryParam("returnType", "XML")
				.queryParam("startPage", startPage)
				.queryParam("display", PAGE_SIZE);
		List<String> vars = new ArrayList<>();
		vars.add(properties.key().strip());
		if (occupation != null && !occupation.isBlank()) {
			b.queryParam("occupation", "{occupation}");
			vars.add(occupation.strip());
		}
		if (keyword != null && !keyword.isBlank()) {
			b.queryParam("keyword", "{keyword}");
			vars.add(keyword.strip());
		}
		return b.encode().build(vars.toArray());
	}

	static Page parse(byte[] xml) {
		if (xml == null || xml.length == 0 || new String(xml, StandardCharsets.UTF_8).isBlank()) {
			throw new Work24Exception("고용24 응답이 비어 있습니다.");
		}
		Element root;
		try {
			DocumentBuilderFactory f = DocumentBuilderFactory.newInstance();
			f.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
			f.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
			root = f.newDocumentBuilder().parse(new ByteArrayInputStream(xml))
					.getDocumentElement();
		} catch (Exception e) {
			throw new Work24Exception("고용24 응답을 읽을 수 없습니다: " + e.getClass().getSimpleName());
		}
		String error = text(root, "error");
		if (error != null) {
			throw new Work24Exception("고용24 응답 오류: " + error);
		}
		List<Work24Posting> items = new ArrayList<>();
		NodeList wanted = root.getElementsByTagName("wanted");
		for (int i = 0; i < wanted.getLength(); i++) {
			Node n = wanted.item(i);
			if (!(n instanceof Element e)) {
				continue;
			}
			String id = text(e, "wantedAuthNo");
			String title = text(e, "title");
			if (id == null || title == null) {
				continue;
			}
			String url = text(e, "wantedInfoUrl");
			items.add(new Work24Posting(id, title, text(e, "company"), text(e, "region"), text(e, "career"),
					date(text(e, "regDt")), date(text(e, "closeDt")), url));
		}
		Integer total = null;
		String t = text(root, "total");
		if (t != null) {
			try {
				total = Integer.parseInt(t.strip());
			} catch (NumberFormatException ignored) {
				// 총 건수를 못 읽으면 받은 건수로 대신한다.
			}
		}
		return new Page(total == null ? items.size() : total, items);
	}

	private static String text(Element parent, String tag) {
		NodeList list = parent.getElementsByTagName(tag);
		if (list.getLength() == 0) {
			return null;
		}
		String v = list.item(0).getTextContent();
		return v == null || v.isBlank() ? null : v.strip();
	}

	/** 2026-12-31, 20261231, 26-12-31 형식을 받는다. "채용시까지" 같은 글은 null(상시). */
	static LocalDate date(String s) {
		if (s == null) {
			return null;
		}
		String digits = s.strip();
		try {
			if (digits.matches("\\d{4}-\\d{2}-\\d{2}.*")) {
				return LocalDate.parse(digits.substring(0, 10));
			}
			if (digits.matches("\\d{8}")) {
				return LocalDate.parse(digits, DateTimeFormatter.BASIC_ISO_DATE);
			}
			if (digits.matches("\\d{2}-\\d{2}-\\d{2}.*")) {
				return LocalDate.parse("20" + digits.substring(0, 8));
			}
		} catch (DateTimeParseException ignored) {
			// 날짜가 아닌 값은 상시로 본다.
		}
		return null;
	}

}
