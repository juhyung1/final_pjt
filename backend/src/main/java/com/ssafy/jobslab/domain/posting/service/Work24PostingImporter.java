package com.ssafy.jobslab.domain.posting.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import com.ssafy.jobslab.global.client.work24.Work24Client;
import com.ssafy.jobslab.global.client.work24.Work24Exception;
import com.ssafy.jobslab.global.client.work24.Work24Posting;
import com.ssafy.jobslab.global.client.work24.Work24Properties;

/**
 * 하루 한 번(서울 06:00) 고용24 채용정보를 가져와 job_posting 에 일반 공고처럼 저장한다(provider='WORK24').
 * (provider, external_id) 가 UNIQUE 라서 다시 돌려도 같은 공고는 갱신만 하고 늘어나지 않는다.
 * 마감은 expires_at 으로 판단하므로 따로 지우지 않는다(검색이 지난 마감일을 걸러 낸다).
 * 직군별: app.work24.roles 의 직군마다 직종코드·검색어로 따로 불러 job_role_id 를 그 직군으로 저장한다.
 * 제목에 그 직군 검색어가 없는 공고는 저장하지 않는다(어느 직군도 아닌 공고는 제외). 같은 공고(external_id)가 두 직군에서 나오면 먼저 처리한 직군을 유지한다. roles 가 비면 직군 없이(NULL) 한 번 읽는다.
 * 우리 사이트 직군(1 백엔드, 2 프론트엔드, 3 데이터 엔지니어링, 4 QA)에 검색어가 걸리는 공고만 가져온다.
 * 키(API_24_KEY)가 없으면 INFO 한 줄만 남기고 끝낸다. 직군의 검색어마다 최대 {@value #MAX_PAGES_PER_ROLE}쪽, 한 번에 최대 {@value #MAX_ROWS}건.
 */
@Component
public class Work24PostingImporter {

	private static final Logger log = LoggerFactory.getLogger(Work24PostingImporter.class);
	public static final String PROVIDER = "WORK24";
	public static final int MAX_PAGES_PER_ROLE = 3;
	public static final int MAX_ROWS = 1000;

	private final Work24Client client;
	private final JdbcTemplate db;
	private final Work24Properties properties;
	private final Clock clock;

	@Autowired
	public Work24PostingImporter(Work24Client client, JdbcTemplate db, Work24Properties properties) {
		this(client, db, properties, Clock.system(ZoneId.of("Asia/Seoul")));
	}

	Work24PostingImporter(Work24Client client, JdbcTemplate db, Work24Properties properties, Clock clock) {
		this.client = client;
		this.db = db;
		this.properties = properties;
		this.clock = clock;
	}

	@Scheduled(cron = "0 0 6 * * *", zone = "Asia/Seoul")
	public int importDaily() {
		if (!client.isConfigured()) {
			log.info("고용24 공고 가져오기 건너뜀: API_24_KEY 가 없습니다.");
			return 0;
		}
		List<Work24Properties.Role> roles = properties.roles().isEmpty()
				? List.of(new Work24Properties.Role(null, null, java.util.Collections.singletonList(properties.keyword())))
				: properties.roles();
		Set<String> seen = new HashSet<>();
		int saved = 0;
		try {
			for (Work24Properties.Role role : roles) {
				if (seen.size() >= MAX_ROWS) {
					break;
				}
				saved += importRole(role, seen);
			}
		} catch (Work24Exception e) {
			log.warn("고용24 공고 가져오기 중단: {}", e.getMessage());
		}
		log.info("고용24 공고 {}건 저장·갱신", saved);
		return saved;
	}

	/** 한 직군을 읽는다. seen 은 이번 실행에서 이미 저장한 external_id 라서 다른 직군에서 또 나와도 건너뛴다. */
	private int importRole(Work24Properties.Role role, Set<String> seen) {
		int saved = 0;
		List<String> keywords = role.keywords().isEmpty() ? java.util.Collections.singletonList(null) : role.keywords();
		for (String keyword : keywords) {
			saved += importQuery(role, keyword, seen);
		}
		return saved;
	}

	private int importQuery(Work24Properties.Role role, String keyword, Set<String> seen) {
		int saved = 0;
		for (int page = 1; page <= MAX_PAGES_PER_ROLE; page++) {
			Work24Client.Page result = client.fetchPage(page, role.occupation(), keyword);
			for (Work24Posting p : result.items()) {
				if (seen.size() >= MAX_ROWS) {
					return saved;
				}
				if (!titleMatches(p.title(), role, keyword)) {
					continue;
				}
				if (seen.add(p.externalId())) {
					saved += upsert(p, role.jobRoleId());
				}
			}
			if (result.items().size() < Work24Client.PAGE_SIZE || page * Work24Client.PAGE_SIZE >= result.total()) {
				break;
			}
		}
		return saved;
	}

	/**
	 * 직군이 정해진 조회는 제목에 그 검색어가 실제로 들어 있는 공고만 그 직군으로 저장한다(대소문자·공백 무시).
	 * 고용24 검색이 본문·기업명까지 걸어 오거나 검색어를 무시해도 다른 직군 공고가 이 직군으로 섞이지 않게 한다.
	 */
	static boolean titleMatches(String title, Work24Properties.Role role, String keyword) {
		if (role.jobRoleId() == null || keyword == null || keyword.isBlank()) {
			return true;
		}
		return title != null && normalize(title).contains(normalize(keyword));
	}

	private static String normalize(String s) {
		return s.replaceAll("\\s+", "").toLowerCase(java.util.Locale.ROOT);
	}

	private int upsert(Work24Posting p, Long jobRoleId) {
		LocalDate today = LocalDate.now(clock);
		String company = p.company() == null ? "(기업명 없음)" : p.company();
		String url = p.url() == null || p.url().length() > 2048 ? null : p.url();
		return db.update("""
				INSERT INTO job_posting (provider, external_id, title, company, job_role_id, career_condition, source_url,
				  published_at, expires_at, collected_at, body)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
				ON DUPLICATE KEY UPDATE title = VALUES(title), company = VALUES(company), job_role_id = VALUES(job_role_id), career_condition = VALUES(career_condition),
				  source_url = VALUES(source_url), published_at = VALUES(published_at), expires_at = VALUES(expires_at),
				  collected_at = VALUES(collected_at), body = VALUES(body)
				""", PROVIDER, p.externalId(), trim(p.title(), 255), trim(company, 255), jobRoleId, career(p.career()), url,
				p.publishedAt(), p.expiresAt(), today.atStartOfDay(), body(p));
	}

	/** 목록에는 본문이 없어서 지역·경력만 한 줄로 둔다. 원문은 source_url 에서 본다. */
	private static String body(Work24Posting p) {
		return "지역: " + (p.region() == null ? "-" : p.region()) + "\n경력: " + (p.career() == null ? "-" : p.career());
	}

	static String career(String text) {
		if (text == null) {
			return "ANY";
		}
		if (text.contains("신입")) {
			return "NEWCOMER";
		}
		if (text.contains("경력") && !text.contains("무관")) {
			return "EXPERIENCED";
		}
		return "ANY";
	}

	private static String trim(String s, int max) {
		return s.length() <= max ? s : s.substring(0, max);
	}

}
