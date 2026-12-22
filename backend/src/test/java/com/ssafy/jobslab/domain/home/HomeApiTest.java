package com.ssafy.jobslab.domain.home;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.anonymous;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.time.ZoneId;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

/** JL12 GET /api/home. H2 에 행을 직접 넣고 응답 모양·상한·정렬·분류·소유권을 본다. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "home-tester")
class HomeApiTest {

	@Autowired
	MockMvc mvc;

	@Autowired
	JdbcTemplate db;

	long me;

	long other;

	@BeforeEach
	void users() {
		db.update("INSERT INTO users (login_id, password_hash, name, nickname) VALUES "
				+ "('home-tester','x','t','t'), ('home-other','x','o','o')");
		me = db.queryForObject("SELECT id FROM users WHERE login_id = 'home-tester'", Long.class);
		other = db.queryForObject("SELECT id FROM users WHERE login_id = 'home-other'", Long.class);
	}

	@Test
	void 비로그인은_401() throws Exception {
		mvc.perform(get("/api/home").with(anonymous()))
			.andExpect(status().isUnauthorized())
			.andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
	}

	@Test
	void 탈퇴한_회원은_401() throws Exception {
		db.update("UPDATE users SET status = 'WITHDRAWN' WHERE id = ?", me);
		mvc.perform(get("/api/home")).andExpect(status().isUnauthorized());
	}

	@Test
	void 빈_사용자는_첫_기록_안내와_빈_배열() throws Exception {
		mvc.perform(get("/api/home"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.notices", hasSize(1)))
			.andExpect(jsonPath("$.notices[0].code").value("FIRST_EXPERIENCE"))
			.andExpect(jsonPath("$.notices[0].experienceId").doesNotExist())
			.andExpect(jsonPath("$.recentExperiences", hasSize(0)))
			.andExpect(jsonPath("$.ongoingExperiments", hasSize(0)))
			.andExpect(jsonPath("$.retroExperiments", hasSize(0)))
			.andExpect(jsonPath("$.savedPostings", hasSize(0)));
	}

	@Test
	void 최근_기록은_3건_날짜_id_내림차순() throws Exception {
		long a = experience(me, "2026-11-01", "A");
		long b = experience(me, "2026-11-03", "B");
		long c = experience(me, "2026-11-03", "C");
		experience(me, "2026-10-01", "D");
		mvc.perform(get("/api/home"))
			.andExpect(jsonPath("$.recentExperiences[*].id").value(contains((int) c, (int) b, (int) a)))
			.andExpect(jsonPath("$.recentExperiences[0].doneDate").value("2026-11-03"))
			.andExpect(jsonPath("$.recentExperiences[0].type").value("SELF"))
			.andExpect(jsonPath("$.recentExperiences[0].task").value("C"));
	}

	@Test
	void 체크아웃_안내는_체크아웃_없는_가장_최근_기록_하나() throws Exception {
		long older = experience(me, "2026-11-01", "체크아웃 없음");
		long newest = experience(me, "2026-11-05", "체크아웃 있음");
		checkin(me, newest);
		mvc.perform(get("/api/home"))
			.andExpect(jsonPath("$.notices", hasSize(1)))
			.andExpect(jsonPath("$.notices[0].code").value("NEED_CHECKIN"))
			.andExpect(jsonPath("$.notices[0].experienceId").value(older))
			.andExpect(jsonPath("$.notices[0].experienceTitle").value("체크아웃 없음"))
			.andExpect(jsonPath("$.notices[0].experienceDate").value("2026-11-01"));
	}

	@Test
	void 체크아웃_안내의_제목은_기록_제목이고_없으면_한_일의_앞부분이다() throws Exception {
		long titled = experience(me, "2026-11-01", "한 일 글");
		db.update("UPDATE experience SET title = '제목 있는 기록' WHERE id = ?", titled);
		mvc.perform(get("/api/home")).andExpect(jsonPath("$.notices[0].experienceTitle").value("제목 있는 기록"));
	}

	@Test
	void 체크아웃_안내의_제목이_될_한_일은_100자까지만_준다() throws Exception {
		experience(me, "2026-11-01", "가".repeat(150));
		mvc.perform(get("/api/home")).andExpect(jsonPath("$.notices[0].experienceTitle").value("가".repeat(100)));
	}

	// 같은 테스트 트랜잭션에서 같은 조회를 두 번 하면 MyBatis 1차 캐시가 앞 결과를 돌려주므로 경우마다 테스트를 나눈다.
	@Test
	void 모든_기록에_체크아웃이_있으면_안내가_없다() throws Exception {
		checkin(me, experience(me, "2026-11-01", "A"));
		checkin(me, experience(me, "2026-11-05", "B"));
		mvc.perform(get("/api/home")).andExpect(jsonPath("$.notices", hasSize(0)));
	}

	@Test
	void 실험은_계획은_진행_목록_진행중은_회고_목록으로_겹치지_않는다() throws Exception {
		long planned = experiment(me, "PLANNED", "2026-12-01 10:00:00");
		long running = experiment(me, "IN_PROGRESS", "2026-12-01 10:00:00");
		experiment(me, "COMPLETED", "2026-12-01 10:00:00");
		experiment(me, "STOPPED", "2026-12-01 10:00:00");
		mvc.perform(get("/api/home"))
			.andExpect(jsonPath("$.ongoingExperiments[*].id").value(contains((int) planned)))
			.andExpect(jsonPath("$.retroExperiments[*].id").value(contains((int) running)))
			.andExpect(jsonPath("$.retroExperiments[0].status").value("IN_PROGRESS"))
			.andExpect(jsonPath("$.retroExperiments[0].jobRoleName").isString())
			.andExpect(jsonPath("$.retroExperiments[0].budgetMinutes").value(30))
			.andExpect(jsonPath("$.retroExperiments[0].task").value("실험 IN_PROGRESS"));
	}

	@Test
	void 실험_목록은_각_5건_최근_수정순() throws Exception {
		long[] ids = new long[6];
		for (int i = 0; i < 6; i++) {
			ids[i] = experiment(me, "PLANNED", "2026-12-01 10:0" + i + ":00");
		}
		mvc.perform(get("/api/home"))
			.andExpect(jsonPath("$.ongoingExperiments", hasSize(5)))
			.andExpect(jsonPath("$.ongoingExperiments[*].id")
				.value(contains((int) ids[5], (int) ids[4], (int) ids[3], (int) ids[2], (int) ids[1])));
	}

	@Test
	void 저장_공고는_3건_저장순_스냅샷과_마감여부() throws Exception {
		LocalDate today = LocalDate.now(ZoneId.of("Asia/Seoul"));
		long p1 = scrap(me, "지난 공고", today.minusDays(1).toString(), "2026-11-01 10:00:00");
		long p2 = scrap(me, "오늘 마감", today.toString(), "2026-11-02 10:00:00");
		long p3 = scrap(me, "마감 없음", null, "2026-11-03 10:00:00");
		scrap(me, "가장 오래된 저장", null, "2026-10-01 10:00:00");
		db.update("UPDATE job_posting SET title = '원본 제목 바뀜' WHERE id = ?", p1);
		mvc.perform(get("/api/home"))
			.andExpect(jsonPath("$.savedPostings[*].postingId").value(contains((int) p3, (int) p2, (int) p1)))
			.andExpect(jsonPath("$.savedPostings[0].expired").value(false))
			.andExpect(jsonPath("$.savedPostings[0].expiresAt").doesNotExist())
			.andExpect(jsonPath("$.savedPostings[1].expired").value(false))
			.andExpect(jsonPath("$.savedPostings[2].title").value("지난 공고"))
			.andExpect(jsonPath("$.savedPostings[2].company").value("회사"))
			.andExpect(jsonPath("$.savedPostings[2].expired").value(true));
	}

	@Test
	void 저장_공고에_지원_상태와_메모가_붙고_행이_없으면_둘_다_null() throws Exception {
		long applied = scrap(me, "지원한 공고", null, "2026-11-03 10:00:00");
		long noRow = scrap(me, "지원 정보 없는 공고", null, "2026-11-02 10:00:00");
		long emptyMemo = scrap(me, "메모 빈 공고", null, "2026-11-01 10:00:00");
		application(me, applied, "INTERVIEW", "면접 준비");
		application(me, emptyMemo, "PLANNED", "");
		// 같은 공고에 남이 만든 지원 상태는 내 홈에 섞이지 않는다
		application(other, noRow, "OFFER", "남의 메모");
		mvc.perform(get("/api/home"))
			.andExpect(jsonPath("$.savedPostings[*].postingId").value(contains((int) applied, (int) noRow, (int) emptyMemo)))
			.andExpect(jsonPath("$.savedPostings[0].applicationStatus").value("INTERVIEW"))
			.andExpect(jsonPath("$.savedPostings[0].applicationMemo").value("면접 준비"))
			.andExpect(jsonPath("$.savedPostings[1].applicationStatus").value(nullValue()))
			.andExpect(jsonPath("$.savedPostings[1].applicationMemo").value(nullValue()))
			.andExpect(jsonPath("$.savedPostings[2].applicationStatus").value("PLANNED"))
			.andExpect(jsonPath("$.savedPostings[2].applicationMemo").value(nullValue()))
			.andExpect(content().string(containsString("\"applicationStatus\":null")));
	}

	@Test
	void 다른_사용자_데이터는_보이지_않는다() throws Exception {
		long othersExperience = experience(other, "2026-11-01", "남의 기록");
		checkin(other, othersExperience);
		experiment(other, "PLANNED", "2026-12-01 10:00:00");
		experiment(other, "IN_PROGRESS", "2026-12-01 10:00:00");
		scrap(other, "남의 공고", null, "2026-11-01 10:00:00");
		mvc.perform(get("/api/home"))
			.andExpect(jsonPath("$.notices[0].code").value("FIRST_EXPERIENCE"))
			.andExpect(jsonPath("$.recentExperiences", hasSize(0)))
			.andExpect(jsonPath("$.ongoingExperiments", hasSize(0)))
			.andExpect(jsonPath("$.retroExperiments", hasSize(0)))
			.andExpect(jsonPath("$.savedPostings", hasSize(0)));
	}

	@Test
	void 남이_붙인_체크아웃은_내_체크아웃으로_치지_않는다() throws Exception {
		long mine = experience(me, "2026-11-02", "내 기록");
		db.update("INSERT INTO checkin (user_id, experience_id, reason, done_date) VALUES (?, ?, 'CURIOUS', '2026-11-02')",
				other, mine);
		mvc.perform(get("/api/home"))
			.andExpect(jsonPath("$.notices[0].code").value("NEED_CHECKIN"))
			.andExpect(jsonPath("$.notices[0].experienceId").value(mine));
	}

	private long experience(long userId, String doneDate, String task) {
		db.update("INSERT INTO experience (user_id, done_date, type, task) VALUES (?, ?, 'SELF', ?)", userId,
				LocalDate.parse(doneDate), task);
		return db.queryForObject("SELECT MAX(id) FROM experience", Long.class);
	}

	private void checkin(long userId, long experienceId) {
		db.update("INSERT INTO checkin (user_id, experience_id, reason, done_date) VALUES (?, ?, 'CURIOUS', '2026-11-05')",
				userId, experienceId);
	}

	private long experiment(long userId, String status, String updatedAt) {
		db.update("INSERT INTO experiment (owner_id, job_role_id, task, budget_minutes, status, updated_at) "
				+ "VALUES (?, 1, ?, 30, ?, ?)", userId, "실험 " + status, status, updatedAt);
		return db.queryForObject("SELECT MAX(id) FROM experiment", Long.class);
	}

	private void application(long userId, long postingId, String status, String memo) {
		db.update("INSERT INTO application (user_id, posting_id, status, memo) VALUES (?, ?, ?, ?)", userId, postingId, status,
				memo);
	}

	/** 공고를 만들고 그 공고를 저장한다. 돌려주는 값은 공고 id. */
	private long scrap(long userId, String title, String expiresAt, String savedAt) {
		db.update("INSERT INTO job_posting (provider, title, company, job_role_id, career_condition, expires_at) "
				+ "VALUES ('TEST', ?, '회사', 1, 'ANY', ?)", title, expiresAt == null ? null : LocalDate.parse(expiresAt));
		long posting = db.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
		db.update("INSERT INTO scrap (user_id, posting_id, title_snapshot, company_snapshot, expires_at_snapshot, saved_at) "
				+ "SELECT ?, id, title, company, expires_at, ? FROM job_posting WHERE id = ?", userId, savedAt, posting);
		return posting;
	}

}
