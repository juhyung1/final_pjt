package com.ssafy.jobslab.domain.posting;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.doThrow;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.anonymous;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.util.List;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.schedule.service.ScheduleService;

/** WT-07: 관심 공고를 저장하면 마감일이 내 일정(DEADLINE, source=SCRAP)에 들어가고, 저장을 풀면 그 일정만 빠진다. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "ss-tester")
class ScrapScheduleApiTest {

	@Autowired MockMvc mvc;
	@Autowired JdbcTemplate db;
	@MockitoSpyBean ScheduleService schedules;
	long tester;
	long other;

	@BeforeEach void setup() {
		db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES ('ss-tester','x','t','t'),('ss-other','x','o','o')");
		tester = db.queryForObject("SELECT id FROM users WHERE login_id='ss-tester'", Long.class);
		other = db.queryForObject("SELECT id FROM users WHERE login_id='ss-other'", Long.class);
	}

	/** 운영자 수정 테스트는 커밋 뒤 갱신이 돌아야 해서 트랜잭션 없이 돈다. 그때 남은 행을 지운다(다른 테스트에서는 함께 롤백된다). */
	@AfterEach void cleanup() {
		db.update("DELETE FROM user_schedule WHERE user_id IN (SELECT id FROM users WHERE login_id LIKE 'ss-%')");
		db.update("DELETE FROM scrap WHERE user_id IN (SELECT id FROM users WHERE login_id LIKE 'ss-%')");
		db.update("DELETE FROM job_posting WHERE provider='TEST'");
		db.update("DELETE FROM users WHERE login_id LIKE 'ss-%'");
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
		// 본문·원문 링크는 운영자 수정(PATCH)의 필수 칸 검사를 지나려고 넣는다.
		db.update("INSERT INTO job_posting (provider,title,company,job_role_id,career_condition,expires_at,body,source_url) VALUES ('TEST',?,'회사',1,'ANY',?,'본문','https://example.com/jobs/1')", title, expiresAt);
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

	// ================= 운영자가 공고를 고치면 자동 일정도 맞춘다 (12/22) =================

	long member(String loginId) {
		db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES (?,'x','n','n')", loginId);
		return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, loginId);
	}

	void adminEdit(long posting, String json) throws Exception {
		mvc.perform(patch("/api/admin/postings/{id}", posting).with(user("ss-admin").roles("ADMIN")).with(this::csrf)
				.contentType(MediaType.APPLICATION_JSON).content(json)).andExpect(status().isOk());
	}

	/** 이 회원이 이 공고에 가진 마감 일정. "날짜|제목|source" 한 줄씩. */
	List<String> deadlines(long userId, long postingId) {
		return db.query("SELECT schedule_date, title, source FROM user_schedule WHERE user_id=? AND posting_id=? AND type='DEADLINE' ORDER BY id",
				(rs, n) -> rs.getString(1) + "|" + rs.getString(2) + "|" + rs.getString(3), userId, postingId);
	}

	/** 저장한 뒤 그 자동 일정을 회원이 직접 고친다(source 가 NULL 이 된다). */
	void editOwnSchedule(long userId, String loginId, long posting) throws Exception {
		long scheduleId = db.queryForObject("SELECT id FROM user_schedule WHERE user_id=? AND posting_id=?", Long.class, userId, posting);
		mvc.perform(patch("/api/schedules/{id}", scheduleId).with(user(loginId)).with(this::csrf).contentType(MediaType.APPLICATION_JSON)
				.content("{\"type\":\"DEADLINE\",\"title\":\"내가 고침\",\"scheduleDate\":\"2099-01-02\",\"postingId\":" + posting + "}")).andExpect(status().isOk());
	}

	void manualDeadline(long userId, long posting) {
		db.update("INSERT INTO user_schedule (user_id,posting_id,type,title,schedule_date) VALUES (?,?,'DEADLINE','직접 만든 마감','2099-01-03')", userId, posting);
	}

	static final String EDITED = "2099-01-02|내가 고침|null";
	static final String MANUAL = "2099-01-03|직접 만든 마감|null";

	@Test @Transactional(propagation = Propagation.NOT_SUPPORTED) void 운영자가_마감일을_바꾸면_자동_일정만_새_날짜가_된다() throws Exception {
		long p = posting("바뀌는 공고", "2099-12-31");
		long untouched = posting("그대로 공고", "2099-12-31");
		long edited = member("ss-edited");
		long manual = member("ss-manual");
		scrap(p, user("ss-tester"));
		scrap(untouched, user("ss-tester"));
		scrap(p, user("ss-other"));
		scrap(p, user("ss-edited"));
		editOwnSchedule(edited, "ss-edited", p);
		manualDeadline(manual, p);
		scrap(p, user("ss-manual"));
		db.update("INSERT INTO user_schedule (user_id,posting_id,type,title,schedule_date) VALUES (?,?,'INTERVIEW','내 면접','2099-12-31')", tester, p);

		adminEdit(p, "{\"expiresAt\":\"2099-11-15\"}");

		assertThat(deadlines(tester, p)).containsExactly("2099-11-15|회사 바뀌는 공고 마감|SCRAP");
		assertThat(deadlines(other, p)).containsExactly("2099-11-15|회사 바뀌는 공고 마감|SCRAP");
		assertThat(deadlines(edited, p)).containsExactly(EDITED);
		assertThat(deadlines(manual, p)).containsExactly(MANUAL);
		assertThat(deadlines(tester, untouched)).containsExactly("2099-12-31|회사 그대로 공고 마감|SCRAP");
		assertThat(db.queryForObject("SELECT schedule_date FROM user_schedule WHERE user_id=? AND type='INTERVIEW'", String.class, tester)).isEqualTo("2099-12-31");
	}

	@Test @Transactional(propagation = Propagation.NOT_SUPPORTED) void 마감일을_지난_날로_바꾸면_자동_일정은_그_날짜로_옮기고_새로_만들지는_않는다() throws Exception {
		long p = posting("앞당긴 공고", "2099-12-31");
		scrap(p, user("ss-tester"));
		scrap(p, user("ss-other"));
		db.update("DELETE FROM user_schedule WHERE user_id=? AND posting_id=?", other, p);

		adminEdit(p, "{\"expiresAt\":\"2020-01-01\"}");

		assertThat(deadlines(tester, p)).containsExactly("2020-01-01|회사 앞당긴 공고 마감|SCRAP");
		assertThat(deadlines(other, p)).isEmpty();
	}

	@Test @Transactional(propagation = Propagation.NOT_SUPPORTED) void 상시채용으로_바꾸면_자동_일정만_지운다() throws Exception {
		long p = posting("상시 전환 공고", "2099-12-31");
		long edited = member("ss-edited");
		long manual = member("ss-manual");
		scrap(p, user("ss-tester"));
		scrap(p, user("ss-edited"));
		editOwnSchedule(edited, "ss-edited", p);
		manualDeadline(manual, p);
		scrap(p, user("ss-manual"));

		adminEdit(p, "{\"alwaysOpen\":true}");

		assertThat(deadlines(tester, p)).isEmpty();
		assertThat(deadlines(edited, p)).containsExactly(EDITED);
		assertThat(deadlines(manual, p)).containsExactly(MANUAL);
		assertThat(db.queryForObject("SELECT COUNT(*) FROM scrap WHERE posting_id=?", Long.class, p)).isEqualTo(3);
	}

	@Test @Transactional(propagation = Propagation.NOT_SUPPORTED) void 일정_날짜_범위_밖_마감일은_상시채용처럼_자동_일정을_지운다() throws Exception {
		long p = posting("먼 마감 공고", "2099-12-31");
		scrap(p, user("ss-tester"));

		adminEdit(p, "{\"expiresAt\":\"9999-12-31\"}");

		assertThat(deadlines(tester, p)).isEmpty();
	}

	@Test @Transactional(propagation = Propagation.NOT_SUPPORTED) void 상시채용에_마감일이_생기면_저장한_회원에게_저장_때와_같은_규칙으로_만든다() throws Exception {
		long p = posting("마감 생긴 공고", null);
		long manual = member("ss-manual");
		long full = member("ss-full");
		long stranger = member("ss-stranger");
		scrap(p, user("ss-tester"));
		scrap(p, user("ss-other"));
		manualDeadline(manual, p);
		scrap(p, user("ss-manual"));
		scrap(p, user("ss-full"));
		for (int i = 0; i < 500; i++) {
			db.update("INSERT INTO user_schedule (user_id,type,title,schedule_date) VALUES (?,'ETC','x','2099-01-01')", full);
		}

		adminEdit(p, "{\"alwaysOpen\":false,\"expiresAt\":\"2099-05-01\"}");

		assertThat(deadlines(tester, p)).containsExactly("2099-05-01|회사 마감 생긴 공고 마감|SCRAP");
		assertThat(deadlines(other, p)).containsExactly("2099-05-01|회사 마감 생긴 공고 마감|SCRAP");
		assertThat(deadlines(manual, p)).containsExactly(MANUAL);
		assertThat(deadlines(full, p)).isEmpty();
		assertThat(deadlines(stranger, p)).isEmpty();
		// 새로 만든 일정도 저장을 풀면 빠진다
		long scrapId = db.queryForObject("SELECT id FROM scrap WHERE user_id=? AND posting_id=?", Long.class, tester, p);
		mvc.perform(delete("/api/scraps/{id}", scrapId).with(this::csrf)).andExpect(status().isNoContent());
		assertThat(deadlines(tester, p)).isEmpty();
	}

	@Test @Transactional(propagation = Propagation.NOT_SUPPORTED) void 상시채용에_지난_마감일을_넣으면_만들지_않는다() throws Exception {
		long p = posting("지난 날 넣은 공고", null);
		scrap(p, user("ss-tester"));

		adminEdit(p, "{\"alwaysOpen\":false,\"expiresAt\":\"2020-01-01\"}");

		assertThat(deadlines(tester, p)).isEmpty();
	}

	@Test @Transactional(propagation = Propagation.NOT_SUPPORTED) void 지난_공고의_마감을_미래로_늘리면_저장한_회원에게_일정이_생긴다() throws Exception {
		long p = posting("연장 공고", "2020-01-01");
		scrap(p, user("ss-tester"));
		assertThat(deadlines(tester, p)).isEmpty();

		adminEdit(p, "{\"expiresAt\":\"2099-03-03\"}");

		assertThat(deadlines(tester, p)).containsExactly("2099-03-03|회사 연장 공고 마감|SCRAP");
	}

	@Test @Transactional(propagation = Propagation.NOT_SUPPORTED) void 제목이나_회사가_바뀌면_자동_일정_제목도_바뀐다() throws Exception {
		long p = posting("옛 제목", "2099-12-31");
		long edited = member("ss-edited");
		scrap(p, user("ss-tester"));
		scrap(p, user("ss-edited"));
		editOwnSchedule(edited, "ss-edited", p);

		adminEdit(p, "{\"title\":\"새 제목\"}");
		assertThat(deadlines(tester, p)).containsExactly("2099-12-31|회사 새 제목 마감|SCRAP");

		adminEdit(p, "{\"company\":\"새회사\"}");
		assertThat(deadlines(tester, p)).containsExactly("2099-12-31|새회사 새 제목 마감|SCRAP");
		assertThat(deadlines(edited, p)).containsExactly(EDITED);

		adminEdit(p, "{\"title\":\"" + "가".repeat(200) + "\"}");
		String title = db.queryForObject("SELECT title FROM user_schedule WHERE user_id=? AND posting_id=?", String.class, tester, p);
		assertThat(title).hasSize(98).startsWith("새회사 가").endsWith(" 마감");
	}

	@Test @Transactional(propagation = Propagation.NOT_SUPPORTED) void 마감일과_제목이_그대로면_일정을_건드리지_않고_지운_일정을_되살리지_않는다() throws Exception {
		long p = posting("그대로 수정 공고", "2099-12-31");
		scrap(p, user("ss-tester"));
		scrap(p, user("ss-other"));
		db.update("DELETE FROM user_schedule WHERE user_id=? AND posting_id=?", other, p);
		db.update("UPDATE user_schedule SET updated_at='2000-01-01 00:00:00' WHERE user_id=? AND posting_id=?", tester, p);

		adminEdit(p, "{\"title\":\"그대로 수정 공고\",\"company\":\"회사\",\"expiresAt\":\"2099-12-31\",\"careerCondition\":\"NEWCOMER\"}");

		assertThat(db.queryForObject("SELECT COUNT(*) FROM user_schedule WHERE user_id=? AND posting_id=? AND updated_at='2000-01-01 00:00:00'",
				Long.class, tester, p)).isEqualTo(1);
		assertThat(deadlines(other, p)).isEmpty();

		// 마감이 아직 남은 공고의 날짜를 옮길 때도, 회원이 지운 자동 일정은 되살리지 않는다
		adminEdit(p, "{\"expiresAt\":\"2099-10-10\"}");
		assertThat(deadlines(tester, p)).containsExactly("2099-10-10|회사 그대로 수정 공고 마감|SCRAP");
		assertThat(deadlines(other, p)).isEmpty();
	}

	@Test @Transactional(propagation = Propagation.NOT_SUPPORTED) void 일정_맞추기가_실패해도_공고_수정은_성공하고_다시_저장하면_맞춰진다() throws Exception {
		long p = posting("실패하는 공고", null);
		scrap(p, user("ss-tester"));
		doThrow(new CannotAcquireLockException("test")).doCallRealMethod().when(schedules).syncScrapDeadlines(anyLong(), any());

		adminEdit(p, "{\"alwaysOpen\":false,\"expiresAt\":\"2099-05-01\"}");

		assertThat(db.queryForObject("SELECT expires_at FROM job_posting WHERE id=?", String.class, p)).isEqualTo("2099-05-01");
		assertThat(deadlines(tester, p)).isEmpty();
		// 기록에 적은 방법: 상시 채용으로 저장한 뒤 마감일을 다시 저장한다
		adminEdit(p, "{\"alwaysOpen\":true}");
		adminEdit(p, "{\"alwaysOpen\":false,\"expiresAt\":\"2099-05-01\"}");
		assertThat(deadlines(tester, p)).containsExactly("2099-05-01|회사 실패하는 공고 마감|SCRAP");
	}

	/** 저장·취소·일정 변경이 커밋한 값을 봐야 하므로 운영자 수정도 READ_COMMITTED 다. */
	@Test void 운영자_수정_트랜잭션은_READ_COMMITTED다() throws Exception {
		var method = com.ssafy.jobslab.domain.posting.service.AdminPostingService.class.getMethod("update", long.class, java.util.Map.class);
		assertThat(method.getAnnotation(Transactional.class).isolation()).isEqualTo(org.springframework.transaction.annotation.Isolation.READ_COMMITTED);
	}
}
