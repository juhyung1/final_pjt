package com.ssafy.jobslab.domain.challenge;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Arrays;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import com.jayway.jsonpath.JsonPath;

/** W3-03 F1312·F1313 챌린지. 회원 user(USER)·admin(ADMIN). 날짜는 오늘(Asia/Seoul) 기준으로 만든다. */
@SpringBootTest(properties = "app.upload.dir=build/test-uploads")
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser
class ChallengeApiTest {

	static final byte[] PNG = { (byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0 };
	static final LocalDate TODAY = LocalDate.now(ZoneId.of("Asia/Seoul"));

	@Autowired
	MockMvc mockMvc;

	@Autowired
	JdbcTemplate jdbc;

	long user;
	long admin;

	@BeforeEach
	void setUp() {
		user = insertUser("user", "USER");
		admin = insertUser("admin", "ADMIN");
	}

	// --- 등록·삭제 (F1312) ---

	@Test
	@WithMockUser(username = "admin", roles = "ADMIN")
	void 운영자는_이미지와_함께_챌린지를_등록하고_이미지를_받을_수_있다() throws Exception {
		String body = create(new MockMultipartFile("image", "a.txt", "text/plain", PNG), TODAY.toString(),
				TODAY.plusDays(6).toString(), "3")
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.title").value("일주일 체크아웃"))
				.andExpect(jsonPath("$.jobRoleName").isNotEmpty())
				.andExpect(jsonPath("$.period").value("ONGOING"))
				.andExpect(jsonPath("$.imageUrl", startsWith("/api/challenges/images/")))
				.andExpect(jsonPath("$.imageUrl", org.hamcrest.Matchers.endsWith(".png")))
				.andExpect(jsonPath("$.participation").doesNotExist())
				.andReturn().getResponse().getContentAsString();

		mockMvc.perform(get(JsonPath.<String>read(body, "$.imageUrl")))
				.andExpect(status().isOk())
				.andExpect(content().contentType(MediaType.IMAGE_PNG));
	}

	@Test
	@WithMockUser(username = "admin", roles = "ADMIN")
	void 등록_입력이_틀리면_400이다() throws Exception {
		create(new MockMultipartFile("image", "a.png", "image/png", "not image".getBytes()), TODAY.toString(),
				TODAY.toString(), "1")
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("INVALID_IMAGE_TYPE"));
		create(null, TODAY.toString(), TODAY.minusDays(1).toString(), "1")
				.andExpect(jsonPath("$.code").value("INVALID_PERIOD"));
		create(null, TODAY.toString(), TODAY.toString(), "0")
				.andExpect(jsonPath("$.code").value("INVALID_TARGET_COUNT"));
	}

	@Test
	void 회원은_등록_삭제를_못한다() throws Exception {
		create(null, TODAY.toString(), TODAY.toString(), "1").andExpect(status().isForbidden());
		long id = insertChallenge(TODAY, TODAY, 1);
		mockMvc.perform(delete("/api/challenges/{id}", id).with(this::realCsrf)).andExpect(status().isForbidden());
	}

	@Test
	@WithMockUser(username = "admin", roles = "ADMIN")
	void 삭제한_챌린지는_목록과_상세에서_빠진다() throws Exception {
		long id = insertChallenge(TODAY, TODAY, 1);
		mockMvc.perform(delete("/api/challenges/{id}", id).with(this::realCsrf)).andExpect(status().isNoContent());
		mockMvc.perform(get("/api/challenges/{id}", id)).andExpect(status().isNotFound());
		mockMvc.perform(get("/api/challenges")).andExpect(jsonPath("$", hasSize(0)));
		mockMvc.perform(delete("/api/challenges/{id}", id).with(this::realCsrf)).andExpect(status().isNotFound());
	}

	// --- 이미지 교체 (F1312). 커밋·되돌림에 따른 파일 정리는 ChallengeImageReplaceTest ---

	@Test
	void 회원은_이미지를_바꿀_수_없다() throws Exception {
		long id = insertChallenge(TODAY, TODAY, 1);
		replaceImage(id, new MockMultipartFile("image", "a.png", "image/png", PNG)).andExpect(status().isForbidden())
				.andExpect(jsonPath("$.code").value("FORBIDDEN"));
	}

	@Test
	@WithMockUser(username = "admin", roles = "ADMIN")
	void 이미지_교체도_CSRF_토큰이_없으면_403이다() throws Exception {
		long id = insertChallenge(TODAY, TODAY, 1);
		var request = multipart(HttpMethod.PUT, "/api/challenges/{id}/image", id)
				.file(new MockMultipartFile("image", "a.png", "image/png", PNG));
		mockMvc.perform(request).andExpect(status().isForbidden());
	}

	@Test
	@WithMockUser(username = "admin", roles = "ADMIN")
	void 없거나_지운_챌린지의_이미지는_바꿀_수_없다() throws Exception {
		MockMultipartFile image = new MockMultipartFile("image", "a.png", "image/png", PNG);
		replaceImage(9999, image).andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("CHALLENGE_NOT_FOUND"));
		long id = insertChallenge(TODAY, TODAY, 1);
		jdbc.update("UPDATE challenge SET deleted = TRUE WHERE id = ?", id);
		replaceImage(id, image).andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("CHALLENGE_NOT_FOUND"));
	}

	@Test
	@WithMockUser(username = "admin", roles = "ADMIN")
	void 교체할_파일이_없거나_형식_크기가_틀리면_400이다() throws Exception {
		long id = insertChallenge(TODAY, TODAY, 1);
		replaceImage(id, null).andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("IMAGE_REQUIRED"));
		replaceImage(id, new MockMultipartFile("image", "a.png", "image/png", new byte[0]))
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("IMAGE_REQUIRED"));
		replaceImage(id, new MockMultipartFile("image", "a.png", "image/png", "not image".getBytes()))
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_IMAGE_TYPE"));
		byte[] large = Arrays.copyOf(PNG, 5 * 1024 * 1024 + 1);
		replaceImage(id, new MockMultipartFile("image", "a.png", "image/png", large))
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("IMAGE_TOO_LARGE"));
		mockMvc.perform(get("/api/challenges/{id}", id)).andExpect(jsonPath("$.imageUrl").isEmpty());
	}

	// --- 목록 ---

	@Test
	void 목록은_진행중_시작전_끝남_순이고_내_참여를_표시한다() throws Exception {
		long ended = insertChallenge(TODAY.minusDays(10), TODAY.minusDays(1), 1);
		long upcoming = insertChallenge(TODAY.plusDays(1), TODAY.plusDays(5), 1);
		long ongoing = insertChallenge(TODAY.minusDays(1), TODAY.plusDays(1), 2);
		join(ongoing).andExpect(status().isCreated());

		mockMvc.perform(get("/api/challenges"))
				.andExpect(jsonPath("$[*].id", contains((int) ongoing, (int) upcoming, (int) ended)))
				.andExpect(jsonPath("$[*].period", contains("ONGOING", "UPCOMING", "ENDED")))
				.andExpect(jsonPath("$[*].joined", contains(true, false, false)));
	}

	// --- 참여 (F1313) ---

	@Test
	void 참여_중복은_409이고_취소_후_다시_참여할_수_있다() throws Exception {
		long id = insertChallenge(TODAY, TODAY.plusDays(3), 2);
		join(id).andExpect(status().isCreated())
				.andExpect(jsonPath("$.participation.progress.achieved").value(0))
				.andExpect(jsonPath("$.participation.progress.targetCount").value(2));
		join(id).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ALREADY_JOINED"));

		long checkin = insertCheckin(user, TODAY);
		certify(id, "CHECKIN", checkin).andExpect(status().isCreated());
		leave(id).andExpect(status().isNoContent());
		leave(id).andExpect(status().isNotFound());
		mockMvc.perform(get("/api/challenges/{id}", id)).andExpect(jsonPath("$.participation").doesNotExist());

		join(id).andExpect(status().isCreated()).andExpect(jsonPath("$.participation.progress.achieved").value(1));
	}

	@Test
	void 끝난_챌린지에는_참여할_수_없다() throws Exception {
		long id = insertChallenge(TODAY.minusDays(5), TODAY.minusDays(1), 1);
		join(id).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("CHALLENGE_ENDED"));
		join(9999).andExpect(status().isNotFound());
	}

	// --- 인증 (F1313) ---

	@Test
	void 체크아웃_인증_라벨은_경험_제목이_있으면_제목을_쓴다() throws Exception {
		long id = insertChallenge(TODAY.minusDays(1), TODAY.plusDays(1), 2);
		join(id);
		long titled = insertCheckin(user, TODAY);
		jdbc.update("UPDATE experience SET title = '발표 연습' WHERE id = (SELECT experience_id FROM checkin WHERE id = ?)",
				titled);
		long blank = insertCheckin(user, TODAY);
		jdbc.update("UPDATE experience SET title = '  ' WHERE id = (SELECT experience_id FROM checkin WHERE id = ?)",
				blank);
		certify(id, "CHECKIN", titled).andExpect(status().isCreated());
		certify(id, "CHECKIN", blank).andExpect(status().isCreated());

		mockMvc.perform(get("/api/challenges/{id}", id))
				.andExpect(jsonPath("$.participation.certifications[?(@.activityId == " + titled + ")].label")
						.value(contains("발표 연습")))
				.andExpect(jsonPath("$.participation.certifications[?(@.activityId == " + blank + ")].label")
						.value(contains("과제")));
	}

	@Test
	void 체크아웃과_완료한_실험으로_인증하고_달성도를_받는다() throws Exception {
		long id = insertChallenge(TODAY.minusDays(1), TODAY.plusDays(1), 2);
		join(id);
		long checkin = insertCheckin(user, TODAY);
		long experiment = insertExperiment(user, true);

		certify(id, "CHECKIN", checkin).andExpect(status().isCreated())
				.andExpect(jsonPath("$.achieved").value(1)).andExpect(jsonPath("$.rate").value(50));
		certify(id, "checkin", checkin).andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("ALREADY_CERTIFIED"));
		certify(id, "EXPERIMENT", experiment).andExpect(status().isCreated())
				.andExpect(jsonPath("$.achieved").value(2)).andExpect(jsonPath("$.rate").value(100));

		mockMvc.perform(get("/api/challenges/{id}", id))
				.andExpect(jsonPath("$.participation.certifications[*].activityType",
						contains("EXPERIMENT", "CHECKIN")))
				.andExpect(jsonPath("$.participation.certifications[1].label").value("과제"))
				.andExpect(jsonPath("$.participation.certifications[1].activityDate").value(TODAY.toString()));
		mockMvc.perform(get("/api/challenges")).andExpect(jsonPath("$[0].achieved").value(2));

		mockMvc.perform(delete("/api/challenges/{id}/certifications", id).with(this::realCsrf)
				.param("activityType", "CHECKIN").param("activityId", String.valueOf(checkin)))
				.andExpect(status().isNoContent());
		mockMvc.perform(get("/api/challenges/{id}", id))
				.andExpect(jsonPath("$.participation.progress.achieved").value(1));
	}

	@Test
	void 인증할_수_없는_활동은_거른다() throws Exception {
		long id = insertChallenge(TODAY.minusDays(1), TODAY.plusDays(1), 3);
		long checkin = insertCheckin(user, TODAY);
		certify(id, "CHECKIN", checkin).andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("NOT_JOINED"));
		join(id);

		certify(id, "CHECKIN", insertCheckin(user, TODAY.minusDays(3))).andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("ACTIVITY_OUT_OF_PERIOD"));
		certify(id, "CHECKIN", insertCheckin(admin, TODAY)).andExpect(status().isNotFound());
		certify(id, "EXPERIMENT", insertExperiment(user, false)).andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("EXPERIMENT_NOT_COMPLETED"));
		certify(id, "POST", checkin).andExpect(status().isBadRequest());
	}

	@Test
	void 시작_전_챌린지는_인증할_수_없다() throws Exception {
		long id = insertChallenge(TODAY.plusDays(1), TODAY.plusDays(3), 1);
		join(id).andExpect(status().isCreated()).andExpect(jsonPath("$.period").value("UPCOMING"));
		certify(id, "CHECKIN", insertCheckin(user, TODAY)).andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("CHALLENGE_NOT_ONGOING"));
	}

	@Test
	void 지운_활동의_인증은_달성도에서_빠진다() throws Exception {
		long id = insertChallenge(TODAY, TODAY, 1);
		join(id);
		long checkin = insertCheckin(user, TODAY);
		certify(id, "CHECKIN", checkin).andExpect(jsonPath("$.achieved").value(1));
		jdbc.update("DELETE FROM checkin WHERE id = ?", checkin);

		mockMvc.perform(get("/api/challenges/{id}", id))
				.andExpect(jsonPath("$.participation.progress.achieved").value(0))
				.andExpect(jsonPath("$.participation.certifications", hasSize(0)));
	}

	/** Codex PR #52: 인증 뒤 체크아웃 작성일을 기간 밖으로 고치면 달성에서 빠지고, 다시 기간 안으로 고치면 돌아온다. */
	@Test
	void 인증_뒤_날짜를_기간_밖으로_고친_체크아웃은_달성에서_빠진다() throws Exception {
		long id = insertChallenge(TODAY.minusDays(1), TODAY.plusDays(1), 1);
		join(id);
		long checkin = insertCheckin(user, TODAY);
		certify(id, "CHECKIN", checkin).andExpect(jsonPath("$.achieved").value(1));

		jdbc.update("UPDATE checkin SET created_at = ? WHERE id = ?", TODAY.minusDays(5).atTime(12, 0), checkin);
		mockMvc.perform(get("/api/challenges/{id}", id))
				.andExpect(jsonPath("$.participation.progress.achieved").value(0))
				.andExpect(jsonPath("$.participation.certifications", hasSize(0)));
		mockMvc.perform(get("/api/challenges")).andExpect(jsonPath("$[0].achieved").value(0));

		jdbc.update("UPDATE checkin SET created_at = ? WHERE id = ?", TODAY.atTime(12, 0), checkin);
		mockMvc.perform(get("/api/challenges/{id}", id))
				.andExpect(jsonPath("$.participation.progress.achieved").value(1));
	}

	/** 12/03 W3-03: 체크아웃은 미래 날짜도 저장되므로, 미래 날짜 활동으로 목표를 미리 채우지 못하게 한다. */
	@Test
	void 오늘_이후_날짜의_체크아웃은_인증할_수_없다() throws Exception {
		long id = insertChallenge(TODAY.minusDays(1), TODAY.plusDays(5), 1);
		join(id);
		certify(id, "CHECKIN", insertCheckin(user, TODAY.plusDays(1))).andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("ACTIVITY_IN_FUTURE"));
		certify(id, "CHECKIN", insertCheckin(user, TODAY)).andExpect(jsonPath("$.achieved").value(1));
	}

	@Test
	void 인증_뒤_날짜를_미래로_고친_체크아웃은_그날까지_달성에서_빠진다() throws Exception {
		long id = insertChallenge(TODAY.minusDays(1), TODAY.plusDays(5), 1);
		join(id);
		long checkin = insertCheckin(user, TODAY);
		certify(id, "CHECKIN", checkin).andExpect(jsonPath("$.achieved").value(1));

		jdbc.update("UPDATE checkin SET created_at = ? WHERE id = ?", TODAY.plusDays(2).atTime(12, 0), checkin);
		mockMvc.perform(get("/api/challenges/{id}", id))
				.andExpect(jsonPath("$.participation.progress.achieved").value(0))
				.andExpect(jsonPath("$.participation.certifications", hasSize(0)));
		mockMvc.perform(get("/api/challenges")).andExpect(jsonPath("$[0].achieved").value(0));

		jdbc.update("UPDATE checkin SET created_at = ? WHERE id = ?", TODAY.atTime(12, 0), checkin);
		mockMvc.perform(get("/api/challenges/{id}", id))
				.andExpect(jsonPath("$.participation.progress.achieved").value(1));
	}

	/** QA D-6: 1분 체크아웃에는 날짜 칸이 없어 done_date 가 옛 경험 날짜다. 인증은 체크아웃을 남긴 날(created_at) 기준이다. */
	@Test
	void 옛_경험에_오늘_남긴_체크아웃도_인증된다() throws Exception {
		long id = insertChallenge(TODAY.minusDays(1), TODAY.plusDays(1), 1);
		join(id);
		long checkin = insertCheckin(user, TODAY.minusDays(30), TODAY.atTime(12, 0));

		certify(id, "CHECKIN", checkin).andExpect(status().isCreated()).andExpect(jsonPath("$.achieved").value(1));
		mockMvc.perform(get("/api/challenges/{id}", id))
				.andExpect(jsonPath("$.participation.certifications", hasSize(1)))
				.andExpect(jsonPath("$.participation.certifications[0].activityDate").value(TODAY.toString()));
	}

	@Test
	void 경험_날짜가_기간_안이어도_챌린지_시작_전에_남긴_체크아웃은_인증할_수_없다() throws Exception {
		long id = insertChallenge(TODAY.minusDays(1), TODAY.plusDays(1), 1);
		join(id);
		long checkin = insertCheckin(user, TODAY, TODAY.minusDays(10).atTime(12, 0));

		certify(id, "CHECKIN", checkin).andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("ACTIVITY_OUT_OF_PERIOD"));
	}

	/** 한국 0~9시에 남긴 체크아웃(UTC로는 전날)이 한국 날짜 기준으로 챌린지 첫날·마지막날에 들어간다. */
	@Test
	void 한국_새벽에_남긴_체크아웃은_그날_한국_날짜로_센다() throws Exception {
		long id = insertChallenge(TODAY, TODAY, 2);
		join(id);
		long dawn = insertCheckin(user, TODAY.minusDays(20), TODAY.atTime(0, 30));
		long lastNight = insertCheckin(user, TODAY.minusDays(20), TODAY.minusDays(1).atTime(23, 59, 59));

		certify(id, "CHECKIN", dawn).andExpect(status().isCreated()).andExpect(jsonPath("$.achieved").value(1));
		certify(id, "CHECKIN", lastNight).andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("ACTIVITY_OUT_OF_PERIOD"));
	}

	// --- 도우미 ---

	ResultActions create(MockMultipartFile image, String start, String end, String target) throws Exception {
		var request = multipart("/api/challenges").param("title", "일주일 체크아웃").param("description", "매일 한 번")
				.param("jobRoleId", "1").param("startDate", start).param("endDate", end).param("targetCount", target);
		if (image != null) {
			request.file(image);
		}
		return mockMvc.perform(request.with(this::realCsrf));
	}

	ResultActions replaceImage(long id, MockMultipartFile image) throws Exception {
		var request = multipart(HttpMethod.PUT, "/api/challenges/{id}/image", id);
		if (image != null) {
			request.file(image);
		}
		return mockMvc.perform(request.with(this::realCsrf));
	}

	ResultActions join(long id) throws Exception {
		return mockMvc.perform(post("/api/challenges/{id}/participation", id).with(this::realCsrf));
	}

	ResultActions leave(long id) throws Exception {
		return mockMvc.perform(delete("/api/challenges/{id}/participation", id).with(this::realCsrf));
	}

	ResultActions certify(long id, String type, long activityId) throws Exception {
		return mockMvc.perform(post("/api/challenges/{id}/certifications", id).with(this::realCsrf)
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"activityType\":\"" + type + "\",\"activityId\":" + activityId + "}"));
	}

	long insertUser(String loginId, String role) {
		jdbc.update("INSERT INTO users (login_id, password_hash, name, nickname, role) VALUES (?, 'x', ?, ?, ?)",
				loginId, loginId, loginId, role);
		return jdbc.queryForObject("SELECT id FROM users WHERE login_id = ?", Long.class, loginId);
	}

	long insertChallenge(LocalDate start, LocalDate end, int target) {
		jdbc.update("INSERT INTO challenge (job_role_id, title, start_date, end_date, target_count, created_by)"
				+ " VALUES (1, '챌린지', ?, ?, ?, ?)", start, end, target, admin);
		return jdbc.queryForObject("SELECT MAX(id) FROM challenge", Long.class);
	}

	/** 경험 날짜와 체크아웃 작성일이 모두 date 인 체크아웃(작성일은 낮 12시). */
	long insertCheckin(long userId, LocalDate date) {
		return insertCheckin(userId, date, date.atTime(12, 0));
	}

	/** 경험(체크아웃 날짜)은 experienceDate, 체크아웃을 남긴 시각(created_at)은 createdAt 인 체크아웃. */
	long insertCheckin(long userId, LocalDate experienceDate, LocalDateTime createdAt) {
		jdbc.update("INSERT INTO experience (user_id, done_date, type, task) VALUES (?, ?, 'PROJECT', '과제')", userId,
				experienceDate);
		long experience = jdbc.queryForObject("SELECT MAX(id) FROM experience", Long.class);
		jdbc.update("INSERT INTO checkin (user_id, experience_id, job_role_id, reason, retry_intent, immersion, done_date,"
				+ " created_at) VALUES (?, ?, 1, '재미있었다', 4, 4, ?, ?)", userId, experience, experienceDate, createdAt);
		return jdbc.queryForObject("SELECT MAX(id) FROM checkin", Long.class);
	}

	/** completed 이면 오늘 회고를 저장한 COMPLETED 실험. */
	long insertExperiment(long userId, boolean completed) {
		jdbc.update("INSERT INTO experiment (owner_id, job_role_id, task, budget_minutes, status)"
				+ " VALUES (?, 1, '실험 과제', 60, ?)", userId, completed ? "COMPLETED" : "IN_PROGRESS");
		long id = jdbc.queryForObject("SELECT MAX(id) FROM experiment", Long.class);
		if (completed) {
			jdbc.update("INSERT INTO retrospective (experiment_id, actual) VALUES (?, '해 봤다')", id);
		}
		return id;
	}

	/** AiJobApiTest 와 같은 이유로 csrf() 대신 실제 쿠키·헤더를 쓴다. */
	MockHttpServletRequest realCsrf(MockHttpServletRequest request) {
		try {
			jakarta.servlet.http.Cookie token = mockMvc.perform(get("/api/health")).andReturn().getResponse()
					.getCookie("XSRF-TOKEN");
			request.setCookies(token);
			request.addHeader("X-XSRF-TOKEN", token.getValue());
			return request;
		} catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}

}
