package com.ssafy.jobslab.domain.mentor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

/**
 * 멘토 신청 API (WT-07). 승인·반려 알림은 AFTER_COMMIT 리스너라 @Transactional 을 붙이지 않는다(서비스가 자기 트랜잭션을 커밋한다).
 * 다른 테스트와 섞이지 않게 회원은 매번 새 아이디로 만들고, 행은 그 회원 id 로만 읽는다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class MentorApplicationApiTest {

	static final String BODY = "{\"field\":\"백엔드\",\"career\":\"스타트업 3년\",\"intro\":\"주니어 질문에 답해 드릴 수 있어요.\"}";

	@Autowired MockMvc mvc;
	@Autowired JdbcTemplate db;

	long newUser(String role) {
		String login = "ma-" + UUID.randomUUID();
		db.update("INSERT INTO users(login_id,password_hash,name,nickname,role) VALUES (?,?,?,?,?)", login, "x", "n", "nick-" + login.substring(3, 11), role);
		return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
	}

	String login(long id) {
		return db.queryForObject("SELECT login_id FROM users WHERE id=?", String.class, id);
	}

	RequestPostProcessor as(long id) {
		return user(login(id)).roles("USER");
	}

	RequestPostProcessor admin(long id) {
		return user(login(id)).roles("ADMIN");
	}

	MockHttpServletRequest csrf(MockHttpServletRequest request) {
		try {
			Cookie token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
			request.setCookies(token);
			request.addHeader("X-XSRF-TOKEN", token.getValue());
			return request;
		} catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}

	String role(long id) {
		return db.queryForObject("SELECT role FROM users WHERE id=?", String.class, id);
	}

	int notes(long userId, String type) {
		return db.queryForObject("SELECT COUNT(*) FROM notification WHERE user_id=? AND type=?", Integer.class, userId, type);
	}

	long applicationId(long userId) {
		return db.queryForObject("SELECT MAX(id) FROM mentor_application WHERE user_id=?", Long.class, userId);
	}

	void apply(long userId) throws Exception {
		mvc.perform(post("/api/mentor-applications").with(as(userId)).with(this::csrf).contentType(MediaType.APPLICATION_JSON).content(BODY))
				.andExpect(status().isCreated());
	}

	@Test
	void 신청하면_대기_상태로_저장되고_내_최근_신청으로_조회된다() throws Exception {
		long u = newUser("USER");
		mvc.perform(get("/api/mentor-applications/me").with(as(u))).andExpect(status().isNoContent());
		mvc.perform(post("/api/mentor-applications").with(as(u)).with(this::csrf).contentType(MediaType.APPLICATION_JSON)
				.content("{\"field\":\"  백엔드 \",\"career\":\"스타트업 3년\",\"intro\":\"소개\"}"))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.status").value("PENDING"))
				.andExpect(jsonPath("$.field").value("백엔드"))
				.andExpect(jsonPath("$.rejectReason").doesNotExist());
		mvc.perform(get("/api/mentor-applications/me").with(as(u))).andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("PENDING")).andExpect(jsonPath("$.career").value("스타트업 3년"));
	}

	@Test
	void 비로그인은_401_CSRF_없으면_403() throws Exception {
		mvc.perform(get("/api/mentor-applications/me")).andExpect(status().isUnauthorized());
		mvc.perform(post("/api/mentor-applications").with(this::csrf).contentType(MediaType.APPLICATION_JSON).content(BODY))
				.andExpect(status().isUnauthorized());
		long u = newUser("USER");
		mvc.perform(post("/api/mentor-applications").with(as(u)).contentType(MediaType.APPLICATION_JSON).content(BODY))
				.andExpect(status().isForbidden());
	}

	@Test
	void 빈칸과_길이_초과는_400_VALIDATION_FAILED() throws Exception {
		long u = newUser("USER");
		for (String bad : new String[] {
				"{\"field\":\"\",\"career\":\"a\",\"intro\":\"a\"}",
				"{\"field\":\"a\",\"career\":\"   \",\"intro\":\"a\"}",
				"{\"field\":\"a\",\"career\":\"a\"}",
				"{\"field\":\"" + "가".repeat(31) + "\",\"career\":\"a\",\"intro\":\"a\"}",
				"{\"field\":\"a\",\"career\":\"" + "가".repeat(101) + "\",\"intro\":\"a\"}",
				"{\"field\":\"a\",\"career\":\"a\",\"intro\":\"" + "가".repeat(501) + "\"}" }) {
			mvc.perform(post("/api/mentor-applications").with(as(u)).with(this::csrf).contentType(MediaType.APPLICATION_JSON).content(bad))
					.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
		}
		mvc.perform(post("/api/mentor-applications").with(as(u)).with(this::csrf).contentType(MediaType.APPLICATION_JSON)
				.content("{\"field\":\"" + "가".repeat(30) + "\",\"career\":\"" + "가".repeat(100) + "\",\"intro\":\"" + "가".repeat(500) + "\"}"))
				.andExpect(status().isCreated());
	}

	@Test
	void 대기_중인_신청이_있으면_또_신청할_수_없다() throws Exception {
		long u = newUser("USER");
		apply(u);
		mvc.perform(post("/api/mentor-applications").with(as(u)).with(this::csrf).contentType(MediaType.APPLICATION_JSON).content(BODY))
				.andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("MENTOR_APPLICATION_PENDING"));
		assertThat(db.queryForObject("SELECT COUNT(*) FROM mentor_application WHERE user_id=?", Integer.class, u)).isEqualTo(1);
	}

	@Test
	void 멘토와_운영자는_신청할_수_없다() throws Exception {
		for (String role : new String[] { "MENTOR", "ADMIN" }) {
			long u = newUser(role);
			mvc.perform(post("/api/mentor-applications").with(as(u)).with(this::csrf).contentType(MediaType.APPLICATION_JSON).content(BODY))
					.andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("MENTOR_APPLICATION_NOT_ALLOWED"));
		}
	}

	@Test
	void 운영자_API는_일반_회원이_403_비로그인은_401() throws Exception {
		long u = newUser("USER");
		mvc.perform(get("/api/admin/mentor-applications").with(as(u))).andExpect(status().isForbidden());
		mvc.perform(get("/api/admin/mentor-applications")).andExpect(status().isUnauthorized());
		mvc.perform(post("/api/admin/mentor-applications/1/approve").with(as(u)).with(this::csrf)).andExpect(status().isForbidden());
	}

	@Test
	void 운영자는_상태별_목록을_본다_잘못된_값은_400() throws Exception {
		long a = newUser("ADMIN");
		long u = newUser("USER");
		apply(u);
		long id = applicationId(u);
		mvc.perform(get("/api/admin/mentor-applications").param("status", "PENDING").param("size", "50").with(admin(a)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.content[?(@.id == " + id + ")]", hasSize(1)))
				.andExpect(jsonPath("$.content[?(@.id == " + id + ")].userId").value(org.hamcrest.Matchers.contains((int) u)))
				.andExpect(jsonPath("$.content[0].passwordHash").doesNotExist());
		mvc.perform(get("/api/admin/mentor-applications").param("status", "APPROVED").param("size", "50").with(admin(a)))
				.andExpect(jsonPath("$.content[?(@.id == " + id + ")]", hasSize(0)));
		mvc.perform(get("/api/admin/mentor-applications").param("status", "DONE").with(admin(a)))
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_STATUS"));
		mvc.perform(get("/api/admin/mentor-applications").param("size", "51").with(admin(a)))
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_PAGE"));
	}

	@Test
	void 승인하면_멘토가_되고_지정_알림이_한_번만_간다() throws Exception {
		long a = newUser("ADMIN");
		long u = newUser("USER");
		long other = newUser("USER");
		apply(u);
		long id = applicationId(u);
		mvc.perform(post("/api/admin/mentor-applications/{id}/approve", id).with(admin(a)).with(this::csrf)).andExpect(status().isNoContent());
		assertThat(role(u)).isEqualTo("MENTOR");
		assertThat(notes(u, "MENTOR_ASSIGNED")).isEqualTo(1);
		assertThat(notes(other, "MENTOR_ASSIGNED")).isZero();
		var row = db.queryForMap("SELECT status, reviewed_by FROM mentor_application WHERE id=?", id);
		assertThat(row.get("status")).isEqualTo("APPROVED");
		assertThat(((Number) row.get("reviewed_by")).longValue()).isEqualTo(a);
		mvc.perform(get("/api/mentor-applications/me").with(as(u))).andExpect(jsonPath("$.status").value("APPROVED"));
		// 두 번째 승인·반려는 이미 처리된 신청이라 409, 역할과 알림은 그대로다.
		mvc.perform(post("/api/admin/mentor-applications/{id}/approve", id).with(admin(a)).with(this::csrf))
				.andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("MENTOR_APPLICATION_ALREADY_REVIEWED"));
		mvc.perform(post("/api/admin/mentor-applications/{id}/reject", id).with(admin(a)).with(this::csrf))
				.andExpect(status().isConflict());
		assertThat(notes(u, "MENTOR_ASSIGNED")).isEqualTo(1);
		assertThat(notes(u, "MENTOR_APPLICATION_REJECTED")).isZero();
	}

	@Test
	void 반려하면_사유가_알림으로_가고_역할은_그대로이며_다시_신청할_수_있다() throws Exception {
		long a = newUser("ADMIN");
		long u = newUser("USER");
		apply(u);
		long id = applicationId(u);
		mvc.perform(post("/api/admin/mentor-applications/{id}/reject", id).with(admin(a)).with(this::csrf)
				.contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\" 경력이 더 필요해요 \"}"))
				.andExpect(status().isNoContent());
		assertThat(role(u)).isEqualTo("USER");
		var note = db.queryForMap("SELECT message, target_type, target_id FROM notification WHERE user_id=? AND type='MENTOR_APPLICATION_REJECTED'", u);
		assertThat(note.get("message")).isEqualTo("멘토 신청이 반려되었어요. 사유: 경력이 더 필요해요");
		assertThat(note.get("target_type")).isEqualTo("MENTOR_APPLICATION");
		assertThat(((Number) note.get("target_id")).longValue()).isEqualTo(id);
		mvc.perform(get("/api/mentor-applications/me").with(as(u)))
				.andExpect(jsonPath("$.status").value("REJECTED")).andExpect(jsonPath("$.rejectReason").value("경력이 더 필요해요"));
		apply(u);
		assertThat(applicationId(u)).isGreaterThan(id);
	}

	@Test
	void 사유_없이_반려해도_되고_사유가_200자를_넘으면_400() throws Exception {
		long a = newUser("ADMIN");
		long u = newUser("USER");
		apply(u);
		long id = applicationId(u);
		mvc.perform(post("/api/admin/mentor-applications/{id}/reject", id).with(admin(a)).with(this::csrf)
				.contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"" + "가".repeat(201) + "\"}"))
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
		mvc.perform(post("/api/admin/mentor-applications/{id}/reject", id).with(admin(a)).with(this::csrf)).andExpect(status().isNoContent());
		assertThat(db.queryForObject("SELECT message FROM notification WHERE user_id=? AND type='MENTOR_APPLICATION_REJECTED'", String.class, u))
				.isEqualTo("멘토 신청이 반려되었어요.");
	}

	@Test
	void 없는_신청은_404_CSRF_없으면_403() throws Exception {
		long a = newUser("ADMIN");
		mvc.perform(post("/api/admin/mentor-applications/{id}/approve", 999999999L).with(admin(a)).with(this::csrf)).andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("MENTOR_APPLICATION_NOT_FOUND"));
		mvc.perform(post("/api/admin/mentor-applications/{id}/reject", 999999999L).with(admin(a)).with(this::csrf)).andExpect(status().isNotFound());
		mvc.perform(post("/api/admin/mentor-applications/{id}/approve", 1L).with(admin(a))).andExpect(status().isForbidden());
	}

	@Test
	void 신청자가_이미_운영자가_됐으면_승인은_409로_되돌아가고_신청은_대기로_남는다() throws Exception {
		long a = newUser("ADMIN");
		long u = newUser("USER");
		apply(u);
		long id = applicationId(u);
		db.update("UPDATE users SET role='ADMIN' WHERE id=?", u);
		mvc.perform(post("/api/admin/mentor-applications/{id}/approve", id).with(admin(a)).with(this::csrf))
				.andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ADMIN_ROLE_LOCKED"));
		assertThat(db.queryForObject("SELECT status FROM mentor_application WHERE id=?", String.class, id)).isEqualTo("PENDING");
	}

	@Test
	void 회원이_탈퇴하면_신청은_지워지고_목록에서_빠진다() throws Exception {
		long a = newUser("ADMIN");
		long u = newUser("USER");
		apply(u);
		long id = applicationId(u);
		db.update("UPDATE users SET status='WITHDRAWN' WHERE id=?", u);
		mvc.perform(get("/api/admin/mentor-applications").param("size", "50").with(admin(a)))
				.andExpect(jsonPath("$.content[?(@.id == " + id + ")]", hasSize(0)));
	}

	@Test
	void 신청자가_탈퇴한_뒤의_승인은_404이고_신청은_대기로_남는다() throws Exception {
		long a = newUser("ADMIN");
		long u = newUser("USER");
		apply(u);
		long id = applicationId(u);
		db.update("UPDATE users SET status='WITHDRAWN' WHERE id=?", u);
		mvc.perform(post("/api/admin/mentor-applications/{id}/approve", id).with(admin(a)).with(this::csrf))
				.andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("USER_NOT_FOUND"));
		assertThat(db.queryForObject("SELECT status FROM mentor_application WHERE id=?", String.class, id)).isEqualTo("PENDING");
		assertThat(role(u)).isEqualTo("USER");
	}
}
