package com.ssafy.jobslab.domain.posting.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import com.ssafy.jobslab.global.client.work24.Work24Client;
import com.ssafy.jobslab.global.client.work24.Work24Exception;
import com.ssafy.jobslab.global.client.work24.Work24Posting;

/**
 * 하루 한 번(서울 06:00) 고용24 채용정보를 가져와 job_posting 에 일반 공고처럼 저장한다(provider='WORK24').
 * (provider, external_id) 가 UNIQUE 라서 다시 돌려도 같은 공고는 갱신만 하고 늘어나지 않는다.
 * 마감은 expires_at 으로 판단하므로 따로 지우지 않는다(검색이 지난 마감일을 걸러 낸다). job_role 은 정하지 않는다(NULL).
 * 키(API_24_KEY)가 없으면 INFO 한 줄만 남기고 끝낸다. 한 번에 최대 {@value #MAX_PAGES}쪽만 읽는다.
 */
@Component
public class Work24PostingImporter {

	private static final Logger log = LoggerFactory.getLogger(Work24PostingImporter.class);
	public static final String PROVIDER = "WORK24";
	static final int MAX_PAGES = 10;

	private final Work24Client client;
	private final JdbcTemplate db;
	private final Clock clock;

	@Autowired
	public Work24PostingImporter(Work24Client client, JdbcTemplate db) {
		this(client, db, Clock.system(ZoneId.of("Asia/Seoul")));
	}

	Work24PostingImporter(Work24Client client, JdbcTemplate db, Clock clock) {
		this.client = client;
		this.db = db;
		this.clock = clock;
	}

	@Scheduled(cron = "0 0 6 * * *", zone = "Asia/Seoul")
	public int importDaily() {
		if (!client.isConfigured()) {
			log.info("고용24 공고 가져오기 건너뜀: API_24_KEY 가 없습니다.");
			return 0;
		}
		int saved = 0;
		try {
			for (int page = 1; page <= MAX_PAGES; page++) {
				Work24Client.Page result = client.fetchPage(page);
				for (Work24Posting p : result.items()) {
					saved += upsert(p);
				}
				if (result.items().size() < Work24Client.PAGE_SIZE || page * Work24Client.PAGE_SIZE >= result.total()) {
					break;
				}
			}
		} catch (Work24Exception e) {
			log.warn("고용24 공고 가져오기 중단: {}", e.getMessage());
		}
		log.info("고용24 공고 {}건 저장·갱신", saved);
		return saved;
	}

	private int upsert(Work24Posting p) {
		LocalDate today = LocalDate.now(clock);
		String company = p.company() == null ? "(기업명 없음)" : p.company();
		String url = p.url() == null || p.url().length() > 2048 ? null : p.url();
		return db.update("""
				INSERT INTO job_posting (provider, external_id, title, company, job_role_id, career_condition, source_url,
				  published_at, expires_at, collected_at, body)
				VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?)
				ON DUPLICATE KEY UPDATE title = VALUES(title), company = VALUES(company), career_condition = VALUES(career_condition),
				  source_url = VALUES(source_url), published_at = VALUES(published_at), expires_at = VALUES(expires_at),
				  collected_at = VALUES(collected_at), body = VALUES(body)
				""", PROVIDER, p.externalId(), trim(p.title(), 255), trim(company, 255), career(p.career()), url,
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
