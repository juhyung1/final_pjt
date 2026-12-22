package com.ssafy.jobslab.global.client.publicdata;

import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.List;

import org.springframework.web.client.RestClient;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/**
 * 재정경제부 공공기관 채용정보 조회서비스(ALIO) 클라이언트.
 * End Point: https://apis.data.go.kr/1051000/recruitment
 *
 * <p>키 처리: Encoding 키를 한 번 더 인코딩하면 403 SERVICE_KEY_IS_NOT_REGISTERED_ERROR 가 난다.
 * 그래서 주소를 직접 만들고 {@link URI} 로 넘겨 RestClient 가 다시 인코딩하지 않게 한다.
 */
public class PublicRecruitmentClient {

	/** NCS 대분류 20 정보통신. 실시간 탭은 이 값으로 고정한다 (API 명세 2.8). */
	public static final String NCS_INFORMATION_COMMUNICATION = "R600020";

	/** 진행 중 정보통신 공고는 수십 건이라 한 번에 받는다. 2026-12-01 기준 47건. */
	private static final int MAX_ROWS = 1000;

	/** 긴 글 한 칸의 최대 길이. 실제 응답에서 가장 긴 칸은 1,500자 남짓이다. 서버 메모리가 1GB 라 상한을 둔다. */
	static final int MAX_TEXT = 4000;

	private static final String CUT_NOTICE = "\n… (뒷부분은 원문에서 확인해 주세요)";

	private static final DateTimeFormatter YMD = DateTimeFormatter.BASIC_ISO_DATE;

	private final RestClient restClient;
	private final PublicDataProperties properties;

	public PublicRecruitmentClient(RestClient.Builder builder, PublicDataProperties properties) {
		this.restClient = builder.build();
		this.properties = properties;
	}

	public boolean isConfigured() {
		return properties.hasServiceKey();
	}

	/** 진행 중인 정보통신 공고 전체. 실패하면 키가 없는 메시지로 {@link PublicDataException} 을 던진다. */
	public List<PublicRecruitment> fetchOngoing() {
		if (!isConfigured()) {
			throw new PublicDataException("공공데이터 서비스 키가 없습니다.");
		}
		ListResponse response;
		try {
			response = restClient.get().uri(listUri()).retrieve().body(ListResponse.class);
		} catch (RuntimeException e) {
			throw new PublicDataException("공공기관 채용정보 호출 실패: 원인=" + e.getClass().getSimpleName());
		}
		if (response == null || response.resultCode() == null || response.resultCode() != 200) {
			throw new PublicDataException("공공기관 채용정보 응답 오류: resultCode="
					+ (response == null ? null : response.resultCode()));
		}
		List<Item> items = response.result() == null ? List.of() : response.result();
		return items.stream().map(PublicRecruitmentClient::toRecruitment).toList();
	}

	private URI listUri() {
		String key = properties.serviceKey().strip();
		String encodedKey = key.contains("%") ? key : URLEncoder.encode(key, StandardCharsets.UTF_8);
		return URI.create(properties.recruitmentBaseUrl() + "/list"
				+ "?serviceKey=" + encodedKey
				+ "&resultType=json"
				+ "&pageNo=1"
				+ "&numOfRows=" + MAX_ROWS
				+ "&ncsCdLst=" + NCS_INFORMATION_COMMUNICATION
				+ "&ongoingYn=Y");
	}

	private static PublicRecruitment toRecruitment(Item item) {
		return new PublicRecruitment(
				item.recrutPblntSn() == null ? 0 : item.recrutPblntSn(),
				item.recrutPbancTtl(),
				item.instNm(),
				item.hireTypeNmLst(),
				item.recrutSeNm(),
				item.workRgnNmLst(),
				parseDate(item.pbancBgngYmd()),
				parseDate(item.pbancEndYmd()),
				item.srcUrl(),
				new PublicRecruitment.Detail(
						longText(item.aplyQlfcCn()),
						longText(item.prefCn()),
						longText(item.prefCondCn()),
						longText(item.scrnprcdrMthdExpln()),
						longText(item.disqlfcRsn()),
						longText(item.acbgCondNmLst()),
						toCount(item.recrutNope()),
						longText(item.ncsCdNmLst()),
						"Y".equalsIgnoreCase(item.replmprYn())));
	}

	private static String longText(String text) {
		if (text == null || text.isBlank()) {
			return null;
		}
		String value = text.replace("\r\n", "\n").replace('\r', '\n').strip();
		if (value.length() <= MAX_TEXT) {
			return value;
		}
		// 잘린 자리가 두 칸짜리 글자(서로게이트 쌍)의 가운데면 한 칸 앞에서 자른다.
		int end = Character.isHighSurrogate(value.charAt(MAX_TEXT - 1)) ? MAX_TEXT - 1 : MAX_TEXT;
		return value.substring(0, end) + CUT_NOTICE;
	}

	/** 채용 인원. 모양이 달라져도 목록 전체가 실패하지 않게 어떤 값이든 받아 양수만 쓴다. */
	private static Integer toCount(Object value) {
		if (value == null) {
			return null;
		}
		try {
			int count = Integer.parseInt(value.toString().strip());
			return count > 0 ? count : null;
		} catch (NumberFormatException e) {
			return null;
		}
	}

	private static LocalDate parseDate(String ymd) {
		if (ymd == null || ymd.isBlank()) {
			return null;
		}
		try {
			return LocalDate.parse(ymd.strip(), YMD);
		} catch (DateTimeParseException e) {
			return null;
		}
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record ListResponse(Integer resultCode, String resultMsg, Integer totalCount, List<Item> result) {
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record Item(
			Long recrutPblntSn,
			String recrutPbancTtl,
			String instNm,
			String hireTypeNmLst,
			String recrutSeNm,
			String workRgnNmLst,
			String pbancBgngYmd,
			String pbancEndYmd,
			String srcUrl,
			String aplyQlfcCn,
			String prefCn,
			String prefCondCn,
			String scrnprcdrMthdExpln,
			String disqlfcRsn,
			String acbgCondNmLst,
			Object recrutNope,
			String ncsCdNmLst,
			String replmprYn) {
	}

}
