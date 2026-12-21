package com.ssafy.jobslab.domain.posting;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.anonymous;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

/** WT-07: 관심 공고를 저장하면 마감일이 내 일정(DEADLINE, source=SCRAP)에 들어가고, 저장을 풀면 그 일정만 빠진다. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "ss-tester")
class ScrapScheduleApiTest {

	@Autowired MockMvc mvc;
	@Autowired JdbcTemplate db;
	long tester;
	long other;

	@BeforeEach void setup() {
		db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES ('ss-tester','x','t','t'),('ss-other','x','o','o')");
		tester = db.queryForObject("SELECT id FROM users WHERE login_id='ss-tester'", Long.class);
		other = db.queryForObject("SELECT id FROM users WHERE login_id='ss-other'", Long.class);
	}

	MockHttpServletRequest csrf(MockHttpServletRequest request) {
		try {
			var token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
			request.setCookies(token);
			request.addHeader("X-XSRF-TOKEN", token.getValue());
			return request;
		} catch (Exception e) { throw new IllegalStateException(e); }
	}

	long posting(String title, String expiresAt) {
		db.update("INSERT INTO job_posting (provider,title,company,job_role_id,career_condition,expires_at) VALUES ('TEST',?,'회사',1,'ANY',?)", title, expiresAt);
		return db.queryForObject("SELECT id FROM job_posting WHERE title=?", Long.class, title);
	}

	String scrap(long posting, org.springframework.test.web.servlet.request.RequestPostProcessor who) throws Exception {
		return mvc.perform(post("/api/scraps").with(who).with(this::csrf).contentType(MediaType.APPLICATION_JSON)
				.content("{\"postingId\":" + posting + ",\"reason\":\"관심\"}")).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
	}

	long count(long userId, long postingId) {
		return db.queryForObject("SELECT COUNT(*) FROM user_schedule WHERE user_id=? AND posting_id=? AND type='DEADLINE'", Long.class, userId, postingId);
	}

	@Test void 저장하면_마감일이_일정에_들어가고_저장을_풀면_빠진다() throws Exception {
		long p = posting("백엔드 공고", "2099-12-31");
		mvc.perform(post("/api/scraps").with(this::csrf).contentType(MediaType.APPLICATION_JSON).content("{\"postingId\":" + p + ",\"reason\":\"관심\"}"))
				.andExpect(status().isCreated()).andExpect(jsonPath("$.scheduleAdded").value(true));
		var row = db.queryForMap("SELECT title, schedule_date, source, type FROM user_schedule WHERE user_id=? AND posting_id=?", tester, p);
		assertThat(row.get("title")).isEqualTo("회사 백엔드 공고 마감");
		assertThat(row.get("schedule_date").toString()).isEqualTo("2099-12-31");
		assertThat(row.get("source")).isEqualTo("SCRAP");
		assertThat(row.get("type")).isEqualTo("DEADLINE");
		mvc.perform(get("/api/schedules").param("from", "2099-12-01").param("to", "2099-12-31")).andExpect(status().isOk())
				.andExpect(jsonPath("$.items[0].title").value("회사 백엔드 공고 마감"));
		long scrapId = db.queryForObject("SELECT id FROM scrap WHERE user_id=?", Long.class, tester);
		mvc.perform(delete("/api/scraps/{id}", scrapId).with(this::csrf)).andExpect(status().isNoContent());
		assertThat(count(tester, p)).isZero();
	}

	@Test void 상시채용과_지난_마감일은_일정을_만들지_않는다() throws Exception {
		long always = posting("상시 공고", null);
		long past = posting("지난 공고", "2020-01-01");
		mvc.perform(post("/api/scraps").with(this::csrf).contentType(MediaType.APPLICATION_JSON).content("{\"postingId\":" + always + ",\"reason\":\"관심\"}"))
				.andExpect(status().isCreated()).andExpect(jsonPath("$.scheduleAdded").value(false));
		mvc.perform(post("/api/scraps").with(this::csrf).contentType(MediaType.APPLICATION_JSON).content("{\"postingId\":" + past + ",\"reason\":\"관심\"}"))
				.andExpect(status().isCreated()).andExpect(jsonPath("$.scheduleAdded").value(false));
		assertThat(count(tester, always)).isZero();
		assertThat(count(tester, past)).isZero();
	}

	@Test void 직접_만든_마감_일정이_있으면_또_만들지_않고_저장을_풀어도_지우지_않는다() throws Exception {
		long p = posting("직접 일정 공고", "2099-11-30");
		db.update("INSERT INTO user_schedule (user_id,posting_id,type,title,schedule_date) VALUES (?,?,'DEADLINE','내가 적은 마감','2099-11-29')", tester, p);
		mvc.perform(post("/api/scraps").with(this::csrf).contentType(MediaType.APPLICATION_JSON).content("{\"postingId\":" + p + ",\"reason\":\"관심\"}"))
				.andExpect(status().isCreated()).andExpect(jsonPath("$.scheduleAdded").value(false));
		assertThat(count(tester, p)).isEqualTo(1);
		long scrapId = db.queryForObject("SELECT id FROM scrap WHERE user_id=?", Long.class, tester);
		mvc.perform(delete("/api/scraps/{id}", scrapId).with(this::csrf)).andExpect(status().isNoContent());
		assertThat(count(tester, p)).isEqualTo(1);
	}

	@Test void 다른_회원의_일정과_다른_일정_종류는_건드리지_않는다() throws Exception {
		long p = posting("공유 공고", "2099-10-10");
		db.update("INSERT INTO user_schedule (user_id,posting_id,type,title,schedule_date,source) VALUES (?,?,'DEADLINE','남의 일정','2099-10-10','SCRAP')", other, p);
		db.update("INSERT INTO user_schedule (user_id,posting_id,type,title,schedule_date) VALUES (?,?,'INTERVIEW','내 면접','2099-10-20')", tester, p);
		scrap(p, user("ss-tester"));
		assertThat(count(tester, p)).isEqualTo(1);
		long scrapId = db.queryForObject("SELECT id FROM scrap WHERE user_id=?", Long.class, tester);
		mvc.perform(delete("/api/scraps/{id}", scrapId).with(this::csrf)).andExpect(status().isNoContent());
		assertThat(count(tester, p)).isZero();
		assertThat(count(other, p)).isEqualTo(1);
		assertThat(db.queryForObject("SELECT COUNT(*) FROM user_schedule WHERE user_id=? AND type='INTERVIEW'", Long.class, tester)).isEqualTo(1);
	}

	@Test void 남의_스크랩을_지워도_내_일정은_그대로다() throws Exception {
		long p = posting("남의 스크랩", "2099-09-09");
		scrap(p, user("ss-other"));
		long otherScrap = db.queryForObject("SELECT id FROM scrap WHERE user_id=?", Long.class, other);
		mvc.perform(delete("/api/scraps/{id}", otherScrap).with(this::csrf)).andExpect(status().isNotFound());
		assertThat(count(other, p)).isEqualTo(1);
	}

	@Test void 직접_고친_일정은_저장을_풀어도_남는다() throws Exception {
		long p = posting("고친 일정 공고", "2099-08-08");
		scrap(p, user("ss-tester"));
		long scheduleId = db.queryForObject("SELECT id FROM user_schedule WHERE user_id=? AND posting_id=?", Long.class, tester, p);
		mvc.perform(patch("/api/schedules/{id}", scheduleId).with(this::csrf).contentType(MediaType.APPLICATION_JSON)
				.content("{\"type\":\"DEADLINE\",\"title\":\"내가 고침\",\"scheduleDate\":\"2099-08-07\",\"postingId\":" + p + "}")).andExpect(status().isOk());
		long scrapId = db.queryForObject("SELECT id FROM scrap WHERE user_id=?", Long.class, tester);
		mvc.perform(delete("/api/scraps/{id}", scrapId).with(this::csrf)).andExpect(status().isNoContent());
		assertThat(count(tester, p)).isEqualTo(1);
	}

	@Test void 일정이_한도면_저장은_되고_일정만_건너뛴다() throws Exception {
		for (int i = 0; i < 500; i++) {
			db.update("INSERT INTO user_schedule (user_id,type,title,schedule_date) VALUES (?,'ETC','x','2099-01-01')", tester);
		}
		long p = posting("한도 공고", "2099-07-07");
		mvc.perform(post("/api/scraps").with(this::csrf).contentType(MediaType.APPLICATION_JSON).content("{\"postingId\":" + p + ",\"reason\":\"관심\"}"))
				.andExpect(status().isCreated()).andExpect(jsonPath("$.scheduleAdded").value(false));
		assertThat(count(tester, p)).isZero();
	}

	@Test void 긴_제목은_100자_안으로_자른다() throws Exception {
		long p = posting("가".repeat(200), "2099-06-06");
		scrap(p, user("ss-tester"));
		String title = db.queryForObject("SELECT title FROM user_schedule WHERE user_id=? AND posting_id=?", String.class, tester, p);
		assertThat(title).hasSize(98).endsWith(" 마감");
	}

	@Test void 로그인하지_않으면_401() throws Exception {
		long p = posting("비로그인 공고", "2099-05-05");
		mvc.perform(post("/api/scraps").with(anonymous()).with(this::csrf).contentType(MediaType.APPLICATION_JSON).content("{\"postingId\":" + p + ",\"reason\":\"관심\"}"))
				.andExpect(status().isUnauthorized());
	}

	@Test void CSRF_토큰이_없으면_403() throws Exception {
		long p = posting("csrf 공고", "2099-04-04");
		mvc.perform(post("/api/scraps").contentType(MediaType.APPLICATION_JSON).content("{\"postingId\":" + p + ",\"reason\":\"관심\"}"))
				.andExpect(status().isForbidden());
		assertThat(count(tester, p)).isZero();
	}

	/** 스크랩 저장은 잠금 뒤의 최신 일정 상태를 봐야 한다: 기본 REPEATABLE READ 면 오래된 스냅샷으로 중복·501번째 일정이 생긴다(ScheduleService.create 와 같은 READ_COMMITTED). */
	@Test void 스크랩_저장_트랜잭션은_READ_COMMITTED다() throws Exception {
		var method = ScrapController.class.getMethod("create", org.springframework.security.core.Authentication.class, ScrapController.Create.class);
		var tx = method.getAnnotation(Transactional.class);
		assertThat(tx).isNotNull();
		assertThat(tx.isolation()).isEqualTo(org.springframework.transaction.annotation.Isolation.READ_COMMITTED);
	}
}
