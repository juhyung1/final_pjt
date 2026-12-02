package com.ssafy.jobslab.domain.home;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.securityContext;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import com.ssafy.jobslab.domain.auth.AuthController;

/** JL12 홈 (S-05). */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class HomeApiTest {

	@Autowired MockMvc mvc;
	@Autowired JdbcTemplate db;

	long me;
	long other;

	@BeforeEach
	void setup() {
		db.update("INSERT INTO users (login_id, password_hash, name, nickname) VALUES ('home-me','x','나','나'),('home-other','x','남','남')");
		me = id("home-me");
		other = id("home-other");
	}

	long id(String loginId) {
		return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, loginId);
	}

	SecurityContext as(long userId, String loginId) {
		var context = SecurityContextHolder.createEmptyContext();
		context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
				new AuthController.UserResponse(userId, loginId, loginId, "USER"), null, List.of(new SimpleGrantedAuthority("ROLE_USER"))));
		return context;
	}

	long experience(long owner, String date, String task) {
		db.update("INSERT INTO experience (user_id, done_date, type, task) VALUES (?,?,'PROJECT',?)", owner, date, task);
		return db.queryForObject("SELECT MAX(id) FROM experience WHERE user_id=?", Long.class, owner);
	}

	void experiment(long owner, String task, String status) {
		db.update("INSERT INTO experiment (owner_id, job_role_id, task, budget_minutes, status) VALUES (?,1,?,60,?)", owner, task, status);
	}

	long posting(String title, LocalDate expiresAt) {
		db.update("INSERT INTO job_posting (provider, external_id, title, company, job_role_id, career_condition, expires_at) VALUES ('MANUAL',?,?,'회사',1,'ANY',?)",
				"home-" + title, title, expiresAt);
		return db.queryForObject("SELECT id FROM job_posting WHERE external_id=?", Long.class, "home-" + title);
	}

	@Test
	void 기록이_없으면_첫_기록_안내와_빈_목록() throws Exception {
		mvc.perform(get("/api/home").with(securityContext(as(me, "home-me"))))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.notices", hasSize(1)))
				.andExpect(jsonPath("$.notices[0].code").value("FIRST_EXPERIENCE"))
				.andExpect(jsonPath("$.recentExperiences", hasSize(0)))
				.andExpect(jsonPath("$.ongoingExperiments", hasSize(0)))
				.andExpect(jsonPath("$.retroExperiments", hasSize(0)))
				.andExpect(jsonPath("$.savedPostings", hasSize(0)));
	}

	@Test
	void 내_것만_최근_3건과_체크인_안내를_준다() throws Exception {
		long a = experience(me, "2026-11-20", "가");
		experience(me, "2026-11-21", "나");
		long c = experience(me, "2026-11-22", "다");
		long d = experience(me, "2026-11-23", "라");
		experience(other, "2026-11-30", "남의 기록");
		// 가장 최근 기록(라)에는 체크인이 있고, 그다음(다)에는 없다.
		db.update("INSERT INTO checkin (user_id, experience_id, reason, done_date) VALUES (?,?,'VOLUNTEER','2026-11-23')", me, d);
		db.update("INSERT INTO checkin (user_id, experience_id, reason, done_date) VALUES (?,?,'VOLUNTEER','2026-11-20')", me, a);

		mvc.perform(get("/api/home").with(securityContext(as(me, "home-me"))))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.recentExperiences", hasSize(3)))
				.andExpect(jsonPath("$.recentExperiences[0].task").value("라"))
				.andExpect(jsonPath("$.recentExperiences[2].task").value("나"))
				.andExpect(jsonPath("$.notices", hasSize(1)))
				.andExpect(jsonPath("$.notices[0].code").value("NEED_CHECKIN"))
				.andExpect(jsonPath("$.notices[0].experienceId").value(c));
	}

	@Test
	void 실험은_상태별로_나누고_완료_중단은_빼고_저장_공고는_마감을_표시한다() throws Exception {
		experience(me, "2026-11-20", "기록");
		experiment(me, "계획한 실험", "PLANNED");
		experiment(me, "하는 중인 실험", "IN_PROGRESS");
		experiment(me, "끝난 실험", "COMPLETED");
		experiment(me, "멈춘 실험", "STOPPED");
		experiment(other, "남의 실험", "IN_PROGRESS");
		LocalDate today = LocalDate.now(ZoneId.of("Asia/Seoul"));
		long open = posting("열린 공고", today.plusDays(3));
		long closed = posting("마감 공고", today.minusDays(1));
		db.update("INSERT INTO scrap (user_id, posting_id, title_snapshot, company_snapshot, saved_at) VALUES (?,?,'옛 제목','회사','2026-11-01 10:00:00')", me, closed);
		db.update("INSERT INTO scrap (user_id, posting_id, title_snapshot, company_snapshot, saved_at) VALUES (?,?,'옛 제목','회사','2026-11-02 10:00:00')", me, open);

		mvc.perform(get("/api/home").with(securityContext(as(me, "home-me"))))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.ongoingExperiments", hasSize(2)))
				.andExpect(jsonPath("$.ongoingExperiments[0].jobRoleName").isNotEmpty())
				.andExpect(jsonPath("$.retroExperiments", hasSize(1)))
				.andExpect(jsonPath("$.retroExperiments[0].task").value("하는 중인 실험"))
				.andExpect(jsonPath("$.savedPostings", hasSize(2)))
				.andExpect(jsonPath("$.savedPostings[0].postingId").value(open))
				.andExpect(jsonPath("$.savedPostings[0].title").value("열린 공고"))
				.andExpect(jsonPath("$.savedPostings[0].expired").value(false))
				.andExpect(jsonPath("$.savedPostings[1].expired").value(true));
	}

	@Test
	void 비회원은_401() throws Exception {
		mvc.perform(get("/api/home")).andExpect(status().isUnauthorized());
	}

}
