package com.ssafy.jobslab.domain.experience;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.List;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.checkin.CheckinService;

/** 리뷰 13: 목록 한 쪽을 읽는 SQL 수가 건수와 상관없이 같다(N+1 이 아니다). JdbcTemplate 의 실행 로그로 센다. */
@SpringBootTest
@ActiveProfiles("test")
@Transactional
class ListQueryCountTest {
	@Autowired ExperienceService experiences;
	@Autowired CheckinService checkins;
	@Autowired JdbcTemplate db;

	@Test
	void 경험과_체크아웃_목록의_SQL_수는_건수와_상관없다() {
		db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES ('count-tester','x','test','test')");
		long user = db.queryForObject("SELECT id FROM users WHERE login_id='count-tester'", Long.class);
		add(user, 1);
		assertThat(count(() -> experiences.list(user, null, null, null, null, null, null, 0, 50, "doneDate,desc"))).isEqualTo(4);
		for (int i = 2; i <= 50; i++) add(user, i);

		assertThat(count(() -> experiences.list(user, null, null, null, null, null, null, 0, 50, "doneDate,desc"))).isEqualTo(4);
		assertThat(count(() -> checkins.list(user, null, null, 0, 50, null))).isEqualTo(2);

		// 태그와 체크아웃이 제 경험에 붙는지, 순서가 그대로인지도 본다
		var page = experiences.list(user, null, null, null, null, null, null, 0, 50, "doneDate,desc");
		assertThat(page.content()).hasSize(50).extracting(ExperienceService.Experience::task).startsWith("일 50", "일 49");
		assertThat(page.content()).allSatisfy(e -> {
			assertThat(e).isEqualTo(experiences.get(user, e.id()));
			assertThat(e.competencies()).hasSize(1);
			assertThat(e.checkins()).extracting(ExperienceService.Checkin::difficulty).containsExactly(e.task());
		});
	}

	private void add(long user, int n) {
		LocalDate date = LocalDate.of(2026, 1, 1).plusDays(n);
		long id = experiences.create(user, new ExperienceService.Request(date, "PROJECT", "일 " + n, null,
				List.of(new ExperienceService.TagInput(1L, 1 + n % 2))));
		checkins.create(user, new CheckinService.Request(id, null, "VOLUNTEER", null, null, "일 " + n, date));
	}

	private static long count(Runnable read) {
		Logger logger = (Logger) LoggerFactory.getLogger(JdbcTemplate.class);
		Level before = logger.getLevel();
		var logs = new ListAppender<ILoggingEvent>();
		logs.start();
		logger.addAppender(logs);
		logger.setLevel(Level.DEBUG);
		try {
			read.run();
		} finally {
			logger.setLevel(before);
			logger.detachAppender(logs);
		}
		return logs.list.stream().filter(e -> e.getFormattedMessage().startsWith("Executing prepared SQL statement")).count();
	}
}
