package com.ssafy.jobslab.global;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import com.jayway.jsonpath.JsonPath;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.ssafy.jobslab.global.client.ai.AiChatClient;

/**
 * WT-02 권한·세션·CSRF 교차 테스트. 요구사항 NF1305·NF1306 의 검증 기준을 자동 테스트로 옮긴 것이다.
 * <p>
 * {@code @WithMockUser} 대신 실제 로그인(POST /api/auth/login)으로 만든 세션과 실제 CSRF 쿠키·헤더를 쓴다.
 * 세션 필터(SecurityConfig 의 users 재조회)·CSRF 필터·URL 권한·서비스의 user_id 조건을 모두 실제로 지나게 하려는 것이다.
 * <p>
 * 표 형식 테스트(@ParameterizedTest)의 각 행이 검증 기록(docs/inji0212/changes/2026-12-03-권한-세션-CSRF-교차-테스트.md)의 표 한 줄이다.
 * 경로의 {exp} 같은 자리는 @BeforeAll 에서 만든 계정 A 의 자원 id 로 바꾼다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
// @BeforeAll 데이터는 롤백되지 않는다. 같은 설정의 다른 테스트 클래스와 캐시된 컨텍스트(H2 DB)를 나눠 쓰지 않도록 끝나면 버린다.
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class SecurityCrossTest {

	static final String PASSWORD = "password123";
	/** A 의 비공개 자원에 넣는 표시. B 의 응답 본문에 이 글자가 나오면 남의 데이터가 섞인 것이다. */
	static final String SECRET = "A-SECRET-MARK";

	@Autowired MockMvc mvc;
	@Autowired JdbcTemplate jdbc;
	@Autowired PasswordEncoder encoder;
	@MockitoBean AiChatClient aiChatClient;

	/** 로그인한 사용자 하나: 세션(JSESSIONID 에 해당)과 CSRF 쿠키. */
	record Actor(String loginId, long id, MockHttpSession session, Cookie csrf) { }

	Actor a, b, mentor, admin;
	final Map<String, Long> ids = new HashMap<>();

	@BeforeAll
	void setUp() throws Exception {
		long aId = insertUser("cross-a", "USER");
		long bId = insertUser("cross-b", "USER");
		insertUser("cross-mentor", "MENTOR");
		insertUser("cross-admin", "ADMIN");

		LocalDate today = LocalDate.now();
		// ── A 의 비공개 자원 ──
		jdbc.update("INSERT INTO experience(user_id,done_date,type,task) VALUES (?,?,'PROJECT',?)", aId, today, SECRET + " 경험");
		long exp = lastId("experience");
		jdbc.update("INSERT INTO experience_competency(experience_id,competency_id,level) VALUES (?,1,2)", exp);
		jdbc.update("INSERT INTO checkin(user_id,experience_id,job_role_id,reason,difficulty,done_date) VALUES (?,?,1,'VOLUNTEER',?,?)",
				aId, exp, SECRET, today);
		long checkin = lastId("checkin");
		jdbc.update("INSERT INTO analysis_snapshot(user_id,period_start,period_end,input_revision,formula_version,dictionary_version,status)"
				+ " VALUES (?,?,?,1,'v1','v1','CURRENT')", aId, today.minusDays(30), today);
		long snap = lastId("analysis_snapshot");
		jdbc.update("INSERT INTO ai_job(owner_id,snapshot_id,job_role_id,feature,status,idempotency_key) VALUES (?,?,1,'EXPERIMENT','SUCCEEDED','cross-a-exp')", aId, snap);
		long aiJob = lastId("ai_job");
		jdbc.update("INSERT INTO ai_job(owner_id,snapshot_id,feature,status,idempotency_key) VALUES (?,?,'BRIEFING','FAILED','cross-a-failed')", aId, snap);
		long failedJob = lastId("ai_job");
		// B1 역량 추천: A 의 경험에 대한 SKILL_TAG 작업과 PENDING 추천 한 건
		jdbc.update("INSERT INTO ai_job(owner_id,experience_id,feature,status,idempotency_key) VALUES (?,?,'SKILL_TAG','SUCCEEDED','cross-a-skill-tag')", aId, exp);
		long skillTagJob = lastId("ai_job");
		jdbc.update("INSERT INTO skill_tag_suggestion(experience_id,ai_job_id,competency_id,experience_revision,suggestion_rank,suggested_level,reason) VALUES (?,?,2,1,1,1,?)", exp, skillTagJob, SECRET);
		long skillTag = lastId("skill_tag_suggestion");
		jdbc.update("INSERT INTO experiment_proposal(ai_job_id,user_id,job_role_id,task,budget_minutes) VALUES (?,?,1,?,30)", aiJob, aId, SECRET);
		long proposal = lastId("experiment_proposal");
		jdbc.update("INSERT INTO experiment(owner_id,job_role_id,task,budget_minutes,status,before_snapshot_id) VALUES (?,1,?,30,'PLANNED',?)", aId, SECRET + " 계획", snap);
		long planned = lastId("experiment");
		jdbc.update("INSERT INTO experiment(owner_id,job_role_id,task,budget_minutes,status,before_snapshot_id) VALUES (?,1,?,30,'IN_PROGRESS',?)", aId, SECRET + " 진행", snap);
		long running = lastId("experiment");
		jdbc.update("INSERT INTO experiment(owner_id,job_role_id,task,budget_minutes,status,before_snapshot_id,after_snapshot_id) VALUES (?,1,?,30,'COMPLETED',?,?)", aId, SECRET + " 완료", snap, snap);
		long completed = lastId("experiment");
		jdbc.update("INSERT INTO retrospective(experiment_id,actual) VALUES (?,?)", completed, SECRET + " 회고");
		jdbc.update("INSERT INTO post(author_id,board_type,title,body,visibility) VALUES (?,'FREE',?,'body','PRIVATE')", aId, SECRET + " 비공개 글");
		long privatePost = lastId("post");
		jdbc.update("INSERT INTO post(author_id,board_type,title,body,visibility) VALUES (?,'FREE','A 공개 글','body','PUBLIC')", aId);
		long publicPost = lastId("post");
		jdbc.update("INSERT INTO comment(post_id,author_id,body) VALUES (?,?,'A 댓글')", publicPost, aId);
		long comment = lastId("comment");
		jdbc.update("INSERT INTO job_posting(provider,title,company,job_role_id,career_condition) VALUES ('MANUAL','교차 공고','회사',1,'ANY')");
		long posting = lastId("job_posting");
		jdbc.update("INSERT INTO scrap(user_id,posting_id,title_snapshot,company_snapshot,reason,note) VALUES (?,?,'교차 공고','회사','관심',?)", aId, posting, SECRET);
		long scrap = lastId("scrap");
		jdbc.update("INSERT INTO application(user_id,posting_id,status,memo) VALUES (?,?,'INTERVIEW',?)", aId, posting, SECRET);
		jdbc.update("INSERT INTO user_schedule(user_id,posting_id,type,title,schedule_date,memo) VALUES (?,?,'INTERVIEW',?,'2026-12-10',?)", aId, posting, SECRET + " 일정", SECRET);
		long schedule = lastId("user_schedule");
		// A 의 GitHub 연결 (JL16b). 로그인 이름에 표시 글자를 넣어 B 의 응답에 섞이면 잡는다
		jdbc.update("INSERT INTO oauth_account(user_id,provider,provider_user_id,provider_login) VALUES (?,'GITHUB','90001',?)", aId, SECRET + "-gh");
		// A 의 알림 (WD-01). 문구에 표시 글자를 넣어 B 의 응답에 섞이면 잡는다
		jdbc.update("INSERT INTO notification(user_id,type,target_type,target_id,actor_id,message) VALUES (?,'FOLLOWED','USER',?,?,?)", aId, bId, bId, SECRET + " 알림");
		long notif = lastId("notification");
		long adminId = jdbc.queryForObject("SELECT id FROM users WHERE login_id='cross-admin'", Long.class);
		jdbc.update("INSERT INTO challenge(job_role_id,title,start_date,end_date,target_count,created_by) VALUES (1,'교차 챌린지',?,?,3,?)",
				today.minusDays(1), today.plusDays(30), adminId);
		long challenge = lastId("challenge");

		// ── B 의 자기 자원 (요청 본문이 형식 검사를 통과하도록) ──
		jdbc.update("INSERT INTO experience(user_id,done_date,type,task) VALUES (?,?,'PROJECT','B 경험')", bId, today);
		long bExp = lastId("experience");
		jdbc.update("INSERT INTO analysis_snapshot(user_id,period_start,period_end,input_revision,formula_version,dictionary_version,status)"
				+ " VALUES (?,?,?,1,'v1','v1','CURRENT')", bId, today.minusDays(30), today);
		long bSnap = lastId("analysis_snapshot");

		// ── A 의 멘토 공유 링크 (JL15). token_hash 는 아무 64자 16진수면 된다 ──
		jdbc.update("INSERT INTO share_link(owner_id,snapshot_id,job_role_id,token_hash,expires_at) VALUES (?,?,1,?,?)",
				aId, snap, "a".repeat(64), java.sql.Timestamp.valueOf(LocalDateTime.now().plusDays(7)));
		long share = lastId("share_link");

		ids.putAll(Map.ofEntries(Map.entry("aId", aId), Map.entry("bId", bId), Map.entry("exp", exp), Map.entry("checkin", checkin),
				Map.entry("snap", snap), Map.entry("aiJob", aiJob), Map.entry("failedJob", failedJob), Map.entry("proposal", proposal),
				Map.entry("planned", planned), Map.entry("running", running), Map.entry("completed", completed),
				Map.entry("privatePost", privatePost), Map.entry("publicPost", publicPost), Map.entry("comment", comment),
				Map.entry("posting", posting), Map.entry("scrap", scrap), Map.entry("schedule", schedule), Map.entry("challenge", challenge),
				Map.entry("bExp", bExp), Map.entry("bSnap", bSnap), Map.entry("share", share), Map.entry("skillTag", skillTag),
				Map.entry("notif", notif)));

		a = login("cross-a");
		b = login("cross-b");
		mentor = login("cross-mentor");
		admin = login("cross-admin");
		// B 는 챌린지에 참여해 둔다 (남의 체크아웃으로 인증하는 행을 확인하려고)
		mvc.perform(as(b, post("/api/challenges/{id}/participation", challenge))).andExpect(status().isCreated());
	}

	// ───────────────────────── NF1306: 남의 비공개 자원은 404 ─────────────────────────

	/** B 가 A 의 자원 id 로 부르는 표. 기대값은 모두 404 이고, 호출 뒤 A 의 데이터가 그대로인지도 본다. */
	Stream<Arguments> crossOwnerRequests() {
		return Stream.of(
				// 경험 (inji0212)
				Arguments.of("GET", "/api/experiences/{exp}", null),
				Arguments.of("PATCH", "/api/experiences/{exp}", "{\"doneDate\":\"2026-11-01\",\"type\":\"PROJECT\",\"task\":\"hack\",\"competencies\":[{\"competencyId\":1,\"level\":1}]}"),
				Arguments.of("DELETE", "/api/experiences/{exp}", null),
				// 경험→역량 추천 (WD-01): 남의 경험의 추천 조회·수락, 남의 경험으로 추천 요청
				Arguments.of("GET", "/api/experiences/{exp}/skill-tags", null),
				Arguments.of("PATCH", "/api/experiences/{exp}/skill-tags/{skillTag}", "{\"decision\":\"ACCEPTED\"}"),
				Arguments.of("POST", "/api/ai-jobs", "{\"feature\":\"SKILL_TAG\",\"experienceId\":{exp}}"),
				// 체크아웃 (inji0212)
				Arguments.of("GET", "/api/checkins/{checkin}", null),
				Arguments.of("PATCH", "/api/checkins/{checkin}", "{\"experienceId\":{bExp},\"reason\":\"VOLUNTEER\",\"doneDate\":\"2026-11-01\"}"),
				Arguments.of("DELETE", "/api/checkins/{checkin}", null),
				Arguments.of("POST", "/api/checkins", "{\"experienceId\":{exp},\"reason\":\"VOLUNTEER\",\"doneDate\":\"2026-11-01\"}"),
				// 분석 (juhyung1)
				Arguments.of("GET", "/api/analyses/{snap}", null),
				Arguments.of("GET", "/api/analyses/{snap}/roles/1/evidence", null),
				Arguments.of("GET", "/api/analyses/compare?before={snap}&after={snap}", null),
				Arguments.of("GET", "/api/analyses/compare?before={bSnap}&after={snap}", null),
				// AI 작업·실험 제안 (juhyung1)
				Arguments.of("GET", "/api/ai-jobs/{aiJob}", null),
				Arguments.of("POST", "/api/ai-jobs/{failedJob}/retry", null),
				Arguments.of("POST", "/api/ai-jobs", "{\"feature\":\"BRIEFING\",\"snapshotId\":{snap}}"),
				Arguments.of("GET", "/api/experiment-proposals?aiJobId={aiJob}", null),
				Arguments.of("POST", "/api/experiment-proposals/{proposal}/accept", null),
				// 실험·회고 (juhyung1)
				Arguments.of("GET", "/api/experiments/{planned}", null),
				Arguments.of("GET", "/api/experiments/{completed}", null),
				Arguments.of("PATCH", "/api/experiments/{planned}", "{\"task\":\"hack\"}"),
				Arguments.of("PATCH", "/api/experiments/{planned}/status", "{\"status\":\"IN_PROGRESS\"}"),
				Arguments.of("PATCH", "/api/experiments/{running}/status", "{\"status\":\"STOPPED\"}"),
				Arguments.of("PUT", "/api/experiments/{running}/retrospective", "{\"actual\":\"hack\"}"),
				Arguments.of("PUT", "/api/experiments/{completed}/retrospective", "{\"actual\":\"hack\"}"),
				Arguments.of("DELETE", "/api/experiments/{planned}", null),
				// 게시판 비공개 글 (inji0212)
				Arguments.of("GET", "/api/posts/{privatePost}", null),
				Arguments.of("PATCH", "/api/posts/{privatePost}", "{\"boardType\":\"FREE\",\"title\":\"hack\",\"body\":\"hack\"}"),
				Arguments.of("DELETE", "/api/posts/{privatePost}", null),
				Arguments.of("GET", "/api/posts/{privatePost}/comments", null),
				Arguments.of("POST", "/api/posts/{privatePost}/comments", "{\"body\":\"hack\"}"),
				Arguments.of("POST", "/api/posts", "{\"boardType\":\"FREE\",\"experimentId\":{completed},\"title\":\"hack\",\"body\":\"hack\"}"),
				// 스크랩 (inji0212)
				Arguments.of("PATCH", "/api/scraps/{scrap}", "{\"reason\":\"hack\"}"),
				Arguments.of("DELETE", "/api/scraps/{scrap}", null),
				// 챌린지 인증에 남의 체크아웃 (juhyung1)
				Arguments.of("POST", "/api/challenges/{challenge}/certifications", "{\"activityType\":\"CHECKIN\",\"activityId\":{checkin}}"),
				// 멘토 공유 (JL15, ares-0410): 남의 분석으로 만들기, 남의 공유 회수·다시 만들기
				Arguments.of("POST", "/api/shares", "{\"analysisId\":{snap},\"jobRoleId\":1}"),
				Arguments.of("DELETE", "/api/shares/{share}", null),
				Arguments.of("POST", "/api/shares/{share}/renew", null),
				// 지원 상태 (JL19, ares-0410): 경로에 id 가 없어 "내 행만" 본다. A 만 지원 상태를 가진 공고를 B 가 조회하면 없는 것과 같은 404
				Arguments.of("GET", "/api/postings/{posting}/application", null),
				// 내 일정 (JL20, ares-0410): 남의 일정을 id 로 바꾸거나 지우기
				Arguments.of("PATCH", "/api/schedules/{schedule}", "{\"type\":\"ETC\",\"title\":\"hack\",\"scheduleDate\":\"2026-12-11\"}"),
				Arguments.of("DELETE", "/api/schedules/{schedule}", null),
				// 알림 (WD-01, inji0212): 남의 알림 읽음 처리. 남의 알림과 없는 알림은 같은 404
				Arguments.of("PATCH", "/api/notifications/{notif}/read", null));
	}

	@ParameterizedTest(name = "[{index}] B → {0} {1} = 404")
	@MethodSource("crossOwnerRequests")
	void 남의_비공개_자원은_404이고_데이터가_바뀌지_않는다(String method, String path, String body) throws Exception {
		String before = fingerprintOfA();
		MvcResult result = mvc.perform(as(b, call(method, path, body))).andReturn();
		assertThat(result.getResponse().getStatus()).as(method + " " + path + " → " + result.getResponse().getContentAsString())
				.isEqualTo(404);
		assertThat(result.getResponse().getContentAsString()).doesNotContain(SECRET);
		assertThat(fingerprintOfA()).isEqualTo(before);
	}

	/** 같은 요청을 A 본인이 하면 404 가 아니다(존재하는 자원이라는 대조군). GET 만 본다(본인 수정·삭제는 각 *ApiTest 가 본다). */
	@ParameterizedTest(name = "[{index}] A → GET {0} = 200")
	@CsvSource({
			"/api/experiences/{exp}", "/api/experiences/{exp}/skill-tags", "/api/checkins/{checkin}", "/api/analyses/{snap}", "/api/ai-jobs/{aiJob}",
			"/api/experiments/{planned}", "/api/experiments/{completed}", "/api/posts/{privatePost}", "/api/postings/{posting}/application",
			"/api/schedules?from=2026-12-01&to=2026-12-31", "/api/github/connection", "/api/notifications", "/api/notifications/unread-count" })
	void 대조군_본인은_같은_id로_조회된다(String path) throws Exception {
		mvc.perform(as(a, call("GET", path, null))).andExpect(status().isOk());
	}

	/** 남의 "공개" 글·댓글은 존재를 숨길 이유가 없어 403 NOT_AUTHOR 다 (게시판 결정 기록, 명세 1.4). */
	@ParameterizedTest(name = "[{index}] B → {0} {1} = 403 NOT_AUTHOR")
	@CsvSource(delimiter = '|', value = {
			"PATCH|/api/posts/{publicPost}|{\"boardType\":\"FREE\",\"title\":\"hack\",\"body\":\"hack\"}",
			"DELETE|/api/posts/{publicPost}|",
			"PATCH|/api/comments/{comment}|{\"body\":\"hack\"}",
			"DELETE|/api/comments/{comment}|" })
	void 남의_공개_글과_댓글은_403_NOT_AUTHOR(String method, String path, String body) throws Exception {
		String before = fingerprintOfA();
		mvc.perform(as(b, call(method, path, body))).andExpect(status().isForbidden())
				.andExpect(jsonPath("$.code").value("NOT_AUTHOR"));
		assertThat(fingerprintOfA()).isEqualTo(before);
	}

	/**
	 * 목록·요약 API 가 B 자신의 id 만 돌려준다. 표시 글자만으로는 부족하다(Codex 리뷰, PR #90):
	 * 분석 응답에는 점수·기간만 있고, 홈의 savedPostings 는 공고 제목만 있어 A 의 행이 섞여도 SECRET 이 나오지 않는다.
	 * exact=true 는 id 집합이 정확히 같아야 하고, false 는 B 의 id 안에만 있으면 된다(알림처럼 개수가 상황마다 다른 것).
	 */
	@ParameterizedTest(name = "[{index}] B → GET {0} {1} = B 의 id 만 {2}")
	@CsvSource(delimiter = '|', value = {
			"/api/experiences|$.content[*].id|{bExp}|true",
			"/api/checkins|$.content[*].id||true",
			"/api/analyses|$.content[*].id|{bSnap}|true",
			"/api/analyses/latest|$.id|{bSnap}|true",
			"/api/experiments|$.content[*].id||true",
			"/api/scraps|$.content[*].id||true",
			"/api/applications|$.content[*].id||true",
			"/api/schedules?from=2026-12-01&to=2026-12-31|$.items[*].id||true",
			"/api/notifications|$.content[*].id||true",
			"/api/home|$.recentExperiences[*].id|{bExp}|true",
			"/api/home|$.ongoingExperiments[*].id||true",
			"/api/home|$.retroExperiments[*].id||true",
			"/api/home|$.savedPostings[*].postingId||true",
			"/api/home|$.notices[*].experienceId|{bExp}|false" })
	void 목록은_내_id만_돌려준다(String path, String idPath, String expectedIds, boolean exact) throws Exception {
		String body = mvc.perform(as(b, call("GET", path, null))).andExpect(status().isOk())
				.andReturn().getResponse().getContentAsString();
		Object read = JsonPath.read(body, idPath);
		List<Long> actual = (read instanceof List<?> list ? list.stream() : Stream.of(read))
				.filter(java.util.Objects::nonNull).map(v -> ((Number) v).longValue()).toList();
		List<Long> expected = expectedIds == null ? List.of()
				: Stream.of(fill(expectedIds).split(",")).map(Long::valueOf).toList();
		if (exact) {
			assertThat(actual).as(path + " " + idPath).containsExactlyInAnyOrderElementsOf(expected);
		} else {
			assertThat(actual).as(path + " " + idPath).isSubsetOf(expected);
		}
	}

	/** 본문에 A 의 표시 글자가 들어가는 응답(글 제목·체크아웃 메모)은 글자로도 확인한다. */
	@ParameterizedTest(name = "[{index}] B → GET {0} 에 A 데이터 없음")
	@CsvSource({
			"/api/experiences", "/api/checkins", "/api/checkins?experienceId={exp}", "/api/experiments", "/api/scraps", "/api/applications",
			"/api/schedules?from=2026-12-01&to=2026-12-31", "/api/posts", "/api/posts?keyword=" + SECRET, "/api/users/{aId}", "/api/challenges/{challenge}",
			"/api/github/connection", "/api/notifications", "/api/notifications/unread-count" })
	void 목록에_남의_데이터가_섞이지_않는다(String path) throws Exception {
		MvcResult result = mvc.perform(as(b, call("GET", path, null))).andReturn();
		assertThat(result.getResponse().getStatus()).as(path).isIn(200, 404);
		assertThat(result.getResponse().getContentAsString()).as(path).doesNotContain(SECRET);
	}

	/** GitHub 연결은 id 없이 "내 것"만 다룬다(JL16b). B 가 부르면 A 의 연결이 보이지도 지워지지도 않는다. */
	@Test
	void 남의_GitHub_연결은_보이지도_지워지지도_않는다() throws Exception {
		String before = fingerprintOfA();
		mvc.perform(as(b, get("/api/github/connection"))).andExpect(status().isOk())
				.andExpect(jsonPath("$.connected").value(false)).andExpect(jsonPath("$.login").doesNotExist());
		mvc.perform(as(b, call("DELETE", "/api/github/connection", null))).andExpect(status().isNoContent());
		assertThat(fingerprintOfA()).isEqualTo(before);
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM oauth_account WHERE user_id=?", Integer.class, ids.get("aId"))).isEqualTo(1);
	}

	/** 알림은 id 없이 일괄로 바꾸는 API 가 있다(WD-01). B 의 전체 읽음은 B 의 알림만 바꾸고 A 의 안 읽은 알림·수는 그대로다. */
	@Test
	void 남의_알림은_전체_읽음에도_바뀌지_않는다() throws Exception {
		String before = fingerprintOfA();
		mvc.perform(as(b, get("/api/notifications/unread-count"))).andExpect(status().isOk()).andExpect(jsonPath("$.count").value(0));
		mvc.perform(as(b, call("PATCH", "/api/notifications/read-all", null))).andExpect(status().isOk())
				.andExpect(jsonPath("$.updatedCount").value(0));
		assertThat(fingerprintOfA()).isEqualTo(before);
		mvc.perform(as(a, get("/api/notifications/unread-count"))).andExpect(jsonPath("$.count").value(1));
	}

	@Test
	void 비로그인도_비공개_글을_목록과_상세에서_보지_못한다() throws Exception {
		mvc.perform(get("/api/posts/{id}", ids.get("privatePost"))).andExpect(status().isNotFound());
		String list = mvc.perform(get("/api/posts")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
		assertThat(list).doesNotContain(SECRET);
	}

	// ───────────────────────── WD-01 JL11: 팀 공유 경험의 피드백 ─────────────────────────
	// 팀 상태를 바꾸므로 A·B 대신 행마다 새 사용자를 쓴다. 자세한 경우는 TeamApiTest 가 본다.

	@Test
	void 다른_팀_팀원은_공유된_경험의_피드백을_읽고_쓸_수_없다() throws Exception {
		Actor owner = teamUser("cross-t1-owner"), other = teamUser("cross-t1-other");
		createTeam(owner);
		long exp = sharedExperience(owner);
		createTeam(other);
		assertFeedbackHidden(other, exp, true);
	}

	@Test
	void 팀을_나간_사람은_바로_피드백을_읽고_쓸_수_없다() throws Exception {
		Actor owner = teamUser("cross-t2-owner"), mate = teamUser("cross-t2-mate");
		String code = createTeam(owner);
		mvc.perform(as(mate, post("/api/teams/join")).contentType(MediaType.APPLICATION_JSON)
				.content("{\"inviteCode\":\"" + code + "\"}")).andExpect(status().isOk());
		long exp = sharedExperience(owner);
		mvc.perform(as(mate, get("/api/experiences/{id}/feedbacks", exp))).andExpect(status().isOk());
		mvc.perform(as(mate, delete("/api/teams/me/membership"))).andExpect(status().isNoContent());
		assertFeedbackHidden(mate, exp, false);
	}

	@Test
	void 공유를_끈_경험은_팀원에게_404이고_주인은_200() throws Exception {
		Actor owner = teamUser("cross-t3-owner"), mate = teamUser("cross-t3-mate");
		String code = createTeam(owner);
		mvc.perform(as(mate, post("/api/teams/join")).contentType(MediaType.APPLICATION_JSON)
				.content("{\"inviteCode\":\"" + code + "\"}")).andExpect(status().isOk());
		long exp = sharedExperience(owner);
		mvc.perform(as(owner, delete("/api/teams/me/shares/{id}", exp))).andExpect(status().isNoContent());
		mvc.perform(as(mate, get("/api/experiences/{id}/feedbacks", exp))).andExpect(status().isNotFound());
		mvc.perform(as(owner, get("/api/experiences/{id}/feedbacks", exp))).andExpect(status().isOk());
	}

	Actor teamUser(String loginId) throws Exception {
		insertUser(loginId, "USER");
		return login(loginId);
	}

	/** 팀을 만들고 초대 코드를 돌려준다. */
	String createTeam(Actor actor) throws Exception {
		String body = mvc.perform(as(actor, post("/api/teams")).contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"교차 팀\"}"))
				.andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
		return JsonPath.read(body, "$.inviteCode");
	}

	/** 주인의 경험을 하나 만들어 주인이 속한 팀에 공유한다. */
	long sharedExperience(Actor owner) throws Exception {
		jdbc.update("INSERT INTO experience(user_id,done_date,type,task) VALUES (?,?,'PROJECT',?)", owner.id(), LocalDate.now(), SECRET + " 팀 공유");
		long exp = lastId("experience");
		mvc.perform(as(owner, post("/api/teams/me/shares")).contentType(MediaType.APPLICATION_JSON).content("{\"experienceId\":" + exp + "}"))
				.andExpect(status().isCreated());
		return exp;
	}

	/** GET·POST 피드백이 모두 404 이고, 쓰기가 남지 않았는지 본다. codeCheck 면 오류 코드도 본다. */
	void assertFeedbackHidden(Actor actor, long exp, boolean codeCheck) throws Exception {
		var read = mvc.perform(as(actor, get("/api/experiences/{id}/feedbacks", exp))).andExpect(status().isNotFound());
		var write = mvc.perform(as(actor, post("/api/experiences/{id}/feedbacks", exp)).contentType(MediaType.APPLICATION_JSON)
				.content("{\"body\":\"hack\"}")).andExpect(status().isNotFound());
		if (codeCheck) {
			read.andExpect(jsonPath("$.code").value("EXPERIENCE_NOT_FOUND"));
			write.andExpect(jsonPath("$.code").value("EXPERIENCE_NOT_FOUND"));
		}
		assertThat(read.andReturn().getResponse().getContentAsString()).doesNotContain(SECRET);
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM peer_feedback WHERE experience_id=?", Integer.class, exp)).isZero();
	}

	// ───────────────────────── NF1306: 역할 (URL 단위) ─────────────────────────

	/** /api/admin/** 전부와 서비스에서 ADMIN 을 확인하는 챌린지 등록·삭제. */
	Stream<Arguments> adminRequests() {
		return Stream.of(
				Arguments.of("GET", "/api/admin/users", null),
				Arguments.of("PATCH", "/api/admin/users/{bId}/role", "{\"role\":\"USER\"}"),
				Arguments.of("GET", "/api/admin/postings", null),
				Arguments.of("GET", "/api/admin/postings/{posting}", null),
				Arguments.of("POST", "/api/admin/postings", "{}"),
				Arguments.of("PATCH", "/api/admin/postings/{posting}", "{}"),
				Arguments.of("DELETE", "/api/admin/postings/999999", null),
				Arguments.of("POST", "/api/admin/postings/{posting}/extract", null),
				Arguments.of("GET", "/api/admin/requirements", null),
				Arguments.of("PATCH", "/api/admin/requirements/999999", "{}"),
				Arguments.of("DELETE", "/api/challenges/999999", null));
	}

	@ParameterizedTest(name = "[{index}] {0} {1}: 비로그인 401 · USER 403 · MENTOR 403 · ADMIN 통과")
	@MethodSource("adminRequests")
	void 운영자_API는_ADMIN만(String method, String path, String body) throws Exception {
		mvc.perform(anonymousWithCsrf(call(method, path, body))).andExpect(status().isUnauthorized());
		mvc.perform(as(a, call(method, path, body))).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
		mvc.perform(as(mentor, call(method, path, body))).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
		int adminStatus = mvc.perform(as(admin, call(method, path, body))).andReturn().getResponse().getStatus();
		assertThat(adminStatus).as("ADMIN 은 권한 오류가 아니어야 한다").isNotIn(401, 403);
	}

	@Test
	void 챌린지_등록은_ADMIN만() throws Exception {
		for (Actor actor : List.of(a, mentor)) {
			mvc.perform(as(actor, request(HttpMethod.POST, "/api/challenges").contentType(MediaType.MULTIPART_FORM_DATA)
					.param("title", "t"))).andExpect(status().isForbidden());
		}
	}

	// ───────────────────────── NF1305: 로그인 필요 (401) ─────────────────────────

	/** 비로그인(유효한 CSRF 토큰은 있음)으로 부르면 401 인 회원 전용 API 전부. */
	Stream<Arguments> memberOnlyRequests() {
		return Stream.of(
				"GET /api/users/me", "PATCH /api/users/me", "DELETE /api/users/me", "PUT /api/users/me/password",
				"POST /api/users/me/password/check",
				"GET /api/users/me/profile",
				"PUT /api/users/me/profile", "PUT /api/users/me/interest-roles", "GET /api/users/{aId}",
				"POST /api/users/{aId}/follow", "DELETE /api/users/{aId}/follow", "GET /api/users/{aId}/followers",
				"GET /api/users/{aId}/followings",
				"GET /api/experiences", "POST /api/experiences", "GET /api/experiences/{exp}", "PATCH /api/experiences/{exp}",
				"DELETE /api/experiences/{exp}",
				"GET /api/experiences/{exp}/skill-tags", "PATCH /api/experiences/{exp}/skill-tags/{skillTag}",
				"GET /api/checkins", "POST /api/checkins", "GET /api/checkins/{checkin}", "PATCH /api/checkins/{checkin}",
				"DELETE /api/checkins/{checkin}",
				"GET /api/analyses", "POST /api/analyses", "GET /api/analyses/latest", "GET /api/analyses/{snap}",
				"GET /api/analyses/compare?before={snap}&after={snap}", "GET /api/analyses/{snap}/roles/1/evidence",
				"POST /api/ai-jobs", "GET /api/ai-jobs/{aiJob}", "POST /api/ai-jobs/{failedJob}/retry",
				"GET /api/experiment-proposals?aiJobId={aiJob}", "POST /api/experiment-proposals/{proposal}/accept",
				"POST /api/experiments", "GET /api/experiments", "GET /api/experiments/{planned}", "PATCH /api/experiments/{planned}",
				"PATCH /api/experiments/{planned}/status", "PUT /api/experiments/{running}/retrospective",
				"DELETE /api/experiments/{planned}",
				"GET /api/scraps", "POST /api/scraps", "PATCH /api/scraps/{scrap}", "DELETE /api/scraps/{scrap}",
				"GET /api/home", "GET /api/job-roles/1/baseline", "GET /api/competencies",
				"POST /api/posts", "PATCH /api/posts/{publicPost}", "DELETE /api/posts/{publicPost}",
				"GET /api/users/me/posts?type=WRITTEN", "GET /api/users/me/post-activity",
				"POST /api/posts/{publicPost}/comments", "PATCH /api/comments/{comment}", "DELETE /api/comments/{comment}",
				"GET /api/challenges", "GET /api/challenges/{challenge}", "POST /api/challenges/{challenge}/participation",
				"DELETE /api/challenges/{challenge}/participation", "POST /api/challenges/{challenge}/certifications",
				"DELETE /api/challenges/{challenge}/certifications?activityType=CHECKIN&activityId=1",
				"GET /api/postings/gap?jobRoleId=1", "GET /api/postings?sort=recommended", "GET /api/postings?gapOnly=true",
				"GET /api/teams/me", "POST /api/teams", "GET /api/experiences/{exp}/feedbacks", "PATCH /api/feedbacks/999999", "DELETE /api/feedbacks/999999",
				"GET /api/shares", "POST /api/shares", "DELETE /api/shares/{share}", "POST /api/shares/{share}/renew",
				"GET /api/postings/{posting}/application", "PUT /api/postings/{posting}/application",
				"DELETE /api/postings/{posting}/application", "GET /api/applications",
				"GET /api/schedules?from=2026-12-01&to=2026-12-31", "POST /api/schedules", "PATCH /api/schedules/{schedule}",
				"DELETE /api/schedules/{schedule}",
				"GET /api/notifications", "GET /api/notifications/unread-count", "GET /api/notifications/stream",
				"PATCH /api/notifications/{notif}/read", "PATCH /api/notifications/read-all",
				"GET /api/github/connection", "POST /api/github/connection/start", "GET /api/github/callback?code=x&state=y",
				"DELETE /api/github/connection",
				"POST /api/auth/logout")
				.map(line -> line.split(" ", 2)).map(p -> Arguments.of(p[0], p[1]));
	}

	@ParameterizedTest(name = "[{index}] 비로그인 {0} {1} = 401")
	@MethodSource("memberOnlyRequests")
	void 비로그인은_회원_API에서_401(String method, String path) throws Exception {
		if ("POST /api/auth/logout".equals(method + " " + path)) {
			// 로그아웃은 Spring Security LogoutFilter 가 처리해 세션이 없어도 204 다 (해칠 것이 없는 동작)
			mvc.perform(anonymousWithCsrf(call(method, path, null))).andExpect(status().isNoContent());
			return;
		}
		String before = fingerprintOfA();
		mvc.perform(anonymousWithCsrf(call(method, path, "{}"))).andExpect(status().isUnauthorized())
				.andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
		assertThat(fingerprintOfA()).isEqualTo(before);
	}

	@Test
	void CSRF_토큰_발급은_비로그인도_204와_쿠키() throws Exception {
		mvc.perform(get("/api/auth/csrf")).andExpect(status().isNoContent())
				.andExpect(result -> assertThat(result.getResponse().getCookie("XSRF-TOKEN")).isNotNull());
	}

	@ParameterizedTest(name = "[{index}] 비로그인 GET {0} = 200")
	@CsvSource({ "/api/health", "/api/skills", "/api/job-roles", "/api/job-roles/1", "/api/postings",
			"/api/postings/{posting}", "/api/posts", "/api/posts/{publicPost}", "/api/posts/{publicPost}/comments" })
	void 공개_API는_비로그인도_200(String path) throws Exception {
		mvc.perform(call("GET", path, null)).andExpect(status().isOk());
	}

	// ───────────────────────── JL15 멘토 공유 공개 경로 (/api/shared/*) ─────────────────────────

	/** 형식이 틀린 토큰(abc)이라 404 다. 중요한 것은 인증 때문에 401 이 되지 않는다는 점이다. */
	@Test
	void 공유_공개_조회는_비로그인도_401이_아니다() throws Exception {
		int status = mvc.perform(call("GET", "/api/shared/abc", null)).andReturn().getResponse().getStatus();
		assertThat(status).as("공개 GET 은 401 이 아니어야 한다 (형식이 틀린 토큰은 404)").isNotEqualTo(401);
		assertThat(status).isEqualTo(404);
	}

	@ParameterizedTest(name = "[{index}] 비로그인 {0} /api/shared/abc 는 거부")
	@CsvSource({ "POST", "PATCH", "DELETE" })
	void 공유_경로는_GET_말고는_비로그인에게_닫혀_있다(String method) throws Exception {
		int status = mvc.perform(anonymousWithCsrf(call(method, "/api/shared/abc", "{}"))).andReturn().getResponse().getStatus();
		assertThat(status).as("2xx 도 404 도 아니고 인증 규칙에 걸려야 한다").isIn(401, 403, 405);
	}

	@Test
	void 공유_경로의_와일드카드는_한_단계만_열려_있다() throws Exception {
		mvc.perform(anonymousWithCsrf(call("GET", "/api/shared/abc/extra", null))).andExpect(status().isUnauthorized())
				.andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
	}

	// ───────────────────────── NF1305: CSRF ─────────────────────────

	/** CSRF 토큰 없이 보내면 403 인 변경 요청. 로그인 세션(ADMIN, URL 권한을 통과하는 계정)으로 보낸다. */
	Stream<Arguments> mutatingRequests() {
		return Stream.of(
				// 공개 변경 요청 (로그인 전)
				"POST /api/auth/login", "POST /api/users", "POST /api/auth/email/code", "POST /api/auth/email/verify",
				"POST /api/auth/nickname/check",
				"POST /api/auth/password/forgot", "POST /api/auth/password/reset/check", "POST /api/auth/password/reset",
				"PUT /api/users/me/password", "POST /api/users/me/password/check",
				// 내 담당 전부
				"POST /api/auth/logout", "PATCH /api/users/me", "DELETE /api/users/me", "PUT /api/users/me/profile",
				"PUT /api/users/me/interest-roles", "POST /api/users/{aId}/follow", "DELETE /api/users/{aId}/follow",
				"POST /api/experiences", "PATCH /api/experiences/{exp}", "DELETE /api/experiences/{exp}",
				"PATCH /api/experiences/{exp}/skill-tags/{skillTag}",
				"POST /api/checkins", "PATCH /api/checkins/{checkin}", "DELETE /api/checkins/{checkin}",
				"POST /api/scraps", "PATCH /api/scraps/{scrap}", "DELETE /api/scraps/{scrap}",
				"POST /api/posts", "PATCH /api/posts/{publicPost}", "DELETE /api/posts/{publicPost}",
				"POST /api/posts/{publicPost}/comments", "PATCH /api/comments/{comment}", "DELETE /api/comments/{comment}",
				"PATCH /api/admin/users/{bId}/role", "POST /api/admin/postings", "PATCH /api/admin/postings/{posting}",
				"DELETE /api/admin/postings/{posting}",
				// 대표 엔드포인트 (팀원 담당)
				"POST /api/analyses", "POST /api/ai-jobs", "POST /api/ai-jobs/{failedJob}/retry",
				"POST /api/experiment-proposals/{proposal}/accept", "POST /api/experiments", "PATCH /api/experiments/{planned}",
				"PATCH /api/experiments/{planned}/status", "PUT /api/experiments/{running}/retrospective",
				"DELETE /api/experiments/{planned}", "POST /api/challenges", "DELETE /api/challenges/{challenge}",
				"POST /api/challenges/{challenge}/participation", "DELETE /api/challenges/{challenge}/participation",
				"POST /api/challenges/{challenge}/certifications", "POST /api/admin/postings/{posting}/extract",
				"PATCH /api/admin/requirements/1",
				// 멘토 공유 (JL15)
				"POST /api/shares", "DELETE /api/shares/{share}", "POST /api/shares/{share}/renew",
				// 지원 상태 (JL19)
				"PUT /api/postings/{posting}/application", "DELETE /api/postings/{posting}/application",
				// 내 일정 (JL20)
				"POST /api/schedules", "PATCH /api/schedules/{schedule}", "DELETE /api/schedules/{schedule}",
				// 알림 (WD-01)
				"PATCH /api/notifications/{notif}/read", "PATCH /api/notifications/read-all",
				// GitHub 연결 (JL16b): 콜백은 GET 이라 CSRF 대신 세션의 상태 값이 막는다
				"POST /api/github/connection/start", "DELETE /api/github/connection")
				.map(line -> line.split(" ", 2)).map(p -> Arguments.of(p[0], p[1]));
	}

	@ParameterizedTest(name = "[{index}] CSRF 없음 {0} {1} = 403")
	@MethodSource("mutatingRequests")
	void CSRF_토큰이_없으면_403이고_아무것도_바뀌지_않는다(String method, String path) throws Exception {
		String before = fingerprintOfA() + fingerprintOf("users");
		mvc.perform(call(method, path, "{}").session(admin.session())).andExpect(status().isForbidden())
				.andExpect(jsonPath("$.code").value("FORBIDDEN"));
		assertThat(fingerprintOfA() + fingerprintOf("users")).isEqualTo(before);
	}

	@Test
	void 쿠키와_헤더가_다르거나_한쪽만_있으면_403() throws Exception {
		String body = "{\"reason\":\"hack\"}";
		String path = "/api/scraps/" + ids.get("scrap");
		// 헤더만 (쿠키 없음): 다른 사이트는 쿠키 값을 읽을 수 없으니 짐작한 값만 보낼 수 있다
		mvc.perform(call("PATCH", path, body).session(a.session()).header("X-XSRF-TOKEN", a.csrf().getValue()))
				.andExpect(status().isForbidden());
		// 쿠키만 (헤더 없음): 브라우저가 자동으로 붙이는 쿠키만으로는 통과하지 못한다
		mvc.perform(call("PATCH", path, body).session(a.session()).cookie(a.csrf())).andExpect(status().isForbidden());
		// 둘 다 있지만 값이 다름
		mvc.perform(call("PATCH", path, body).session(a.session()).cookie(a.csrf()).header("X-XSRF-TOKEN", "forged"))
				.andExpect(status().isForbidden());
		// 대조군: 둘 다 같은 값이면 통과 (본인 스크랩이라 200)
		mvc.perform(as(a, call("PATCH", path, "{\"reason\":\"관심\",\"note\":\"" + SECRET + "\"}"))).andExpect(status().isOk());
	}

	// ───────────────────────── NF1305: 세션 ─────────────────────────

	@Test
	void 로그아웃하면_같은_세션은_401() throws Exception {
		insertUser("cross-logout", "USER");
		Actor user = login("cross-logout");
		String oldId = user.session().getId();
		mvc.perform(as(user, get("/api/experiences"))).andExpect(status().isOk());
		mvc.perform(as(user, post("/api/auth/logout"))).andExpect(status().isNoContent())
				.andExpect(result -> assertThat(result.getResponse().getCookie("JSESSIONID").getMaxAge()).isZero());
		assertThat(user.session().isInvalid()).isTrue();
		// 브라우저가 지워지기 전의 JSESSIONID 를 그대로 다시 보내는 상황
		for (String path : List.of("/api/experiences", "/api/users/me")) {
			mvc.perform(get(path).session(user.session()).with(req -> {
				req.setRequestedSessionId(oldId);
				return req;
			})).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
		}
		// /auth/me 는 비회원이면 401 이 아니라 200 + 빈 본문 (D-20)
		mvc.perform(get("/api/auth/me").session(user.session()).with(req -> {
			req.setRequestedSessionId(oldId);
			return req;
		})).andExpect(status().isOk()).andExpect(content().string(""));
	}

	@Test
	void 만료된_세션_id로_오면_401() throws Exception {
		insertUser("cross-expire", "USER");
		Actor user = login("cross-expire");
		String oldId = user.session().getId();
		user.session().invalidate(); // 서버에서 세션 시간이 지나 사라진 상태
		mvc.perform(get("/api/experiences").with(req -> {
			req.setRequestedSessionId(oldId);
			req.setRequestedSessionIdValid(false);
			return req;
		})).andExpect(status().isUnauthorized());
	}

	@Test
	void 로그인하면_세션_id가_바뀌고_이전_세션은_로그인_상태가_아니다() throws Exception {
		insertUser("cross-fixation", "USER");
		Cookie csrf = csrfCookie(null);
		// 공격자가 미리 받아 둔(또는 심어 둔) 세션
		MockHttpSession planted = new MockHttpSession();
		planted.setNew(false);
		String plantedId = planted.getId();
		MvcResult login = mvc.perform(post("/api/auth/login").session(planted).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue())
				.with(req -> {
					req.setRequestedSessionId(plantedId);
					req.setRequestedSessionIdValid(true);
					return req;
				}).contentType(MediaType.APPLICATION_JSON)
				.content("{\"loginId\":\"cross-fixation\",\"password\":\"" + PASSWORD + "\"}"))
				.andExpect(status().isOk()).andReturn();
		MockHttpSession after = (MockHttpSession) login.getRequest().getSession(false);
		assertThat(after.getId()).as("로그인 뒤 세션 id").isNotEqualTo(plantedId);
		// 공격자가 아는 옛 id 로는 로그인 상태가 아니다
		mvc.perform(get("/api/auth/me").with(req -> {
			req.setRequestedSessionId(plantedId);
			req.setRequestedSessionIdValid(false);
			return req;
		})).andExpect(status().isOk()).andExpect(content().string(""));
		mvc.perform(get("/api/auth/me").session(after)).andExpect(status().isOk()).andExpect(jsonPath("$.loginId").value("cross-fixation"));
	}

	// ───────────────────────── W3-04: 역할 변경과 기존 세션 ─────────────────────────

	/** W3-04 결정: 세션은 끊지 않고, 세션 필터가 요청마다 users.role 을 다시 읽어 "다음 요청부터" 새 역할을 쓴다. */
	@Test
	void 역할이_바뀌면_기존_세션의_다음_요청부터_반영된다() throws Exception {
		long userId = insertUser("cross-role", "USER");
		Actor user = login("cross-role");
		mvc.perform(as(user, get("/api/admin/users"))).andExpect(status().isForbidden());

		// 운영자가 MENTOR 부여 → 같은 세션의 다음 요청에서 MENTOR
		mvc.perform(as(admin, call("PATCH", "/api/admin/users/" + userId + "/role", "{\"role\":\"MENTOR\"}"))).andExpect(status().isOk());
		mvc.perform(as(user, get("/api/auth/me"))).andExpect(jsonPath("$.role").value("MENTOR"));
		mvc.perform(as(user, get("/api/admin/users"))).andExpect(status().isForbidden());

		// 회수 → 다음 요청부터 USER
		mvc.perform(as(admin, call("PATCH", "/api/admin/users/" + userId + "/role", "{\"role\":\"USER\"}"))).andExpect(status().isOk());
		mvc.perform(as(user, get("/api/auth/me"))).andExpect(jsonPath("$.role").value("USER"));

		// ADMIN 승격·강등은 API 로는 막혀 있다(409). DB 에서 바꿔도 다음 요청부터 반영되는지(URL 권한까지) 본다.
		jdbc.update("UPDATE users SET role='ADMIN' WHERE id=?", userId);
		mvc.perform(as(user, get("/api/admin/users"))).andExpect(status().isOk());
		jdbc.update("UPDATE users SET role='USER' WHERE id=?", userId);
		mvc.perform(as(user, get("/api/admin/users"))).andExpect(status().isForbidden());
	}

	@Test
	void 탈퇴_처리된_계정의_기존_세션은_다음_요청에서_401() throws Exception {
		long userId = insertUser("cross-withdrawn", "USER");
		Actor user = login("cross-withdrawn");
		jdbc.update("UPDATE users SET status='WITHDRAWN' WHERE id=?", userId);
		mvc.perform(as(user, get("/api/experiences"))).andExpect(status().isUnauthorized());
		mvc.perform(as(user, get("/api/auth/me"))).andExpect(status().isOk()).andExpect(content().string(""));
	}

	// ───────────────────────── 의심했지만 막혀 있던 경로 (회귀 방지) ─────────────────────────

	/**
	 * 의심: 비로그인 요청에는 AnonymousAuthenticationToken(이름 "anonymousUser", isAuthenticated()=true)이 들어가고
	 * CurrentUser.requireId 는 이름(login_id)으로 users 를 찾으니, "anonymousUser" 로 가입한 회원으로 인식될 수 있다.
	 * 실제: 컨트롤러의 Authentication 인자는 request.getUserPrincipal() 에서 오는데, Spring Security 의 요청 래퍼가
	 * 익명 토큰이면 null 을 준다. 그래서 requireId 가 null 을 받아 401 이 된다. 이 동작이 바뀌지 않도록 남긴다.
	 * 해당 API: URL 은 공개(permitAll)인데 서비스에서 requireId 로 회원을 확인하는
	 * GET /api/postings?sort=recommended, GET /api/postings?gapOnly=true. GET /api/postings/gap 은 12/03 부터
	 * SecurityConfig 에서 회원만 받지만 같은 확인을 남긴다.
	 */
	@Test
	void 아이디가_anonymousUser인_회원으로_비로그인_요청이_인식되지_않는다() throws Exception {
		long victim = insertUser("anonymousUser", "USER");
		jdbc.update("INSERT INTO experience(user_id,done_date,type,task) VALUES (?,CURRENT_DATE,'PROJECT','victim')", victim);
		mvc.perform(get("/api/postings/gap").param("jobRoleId", "1")).andExpect(status().isUnauthorized());
		mvc.perform(get("/api/postings").param("sort", "recommended")).andExpect(status().isUnauthorized());
		mvc.perform(get("/api/postings").param("gapOnly", "true")).andExpect(status().isUnauthorized());
	}

	// ───────────────────────── 도우미 ─────────────────────────

	long insertUser(String loginId, String role) {
		jdbc.update("INSERT INTO users(login_id,password_hash,name,nickname,role) VALUES (?,?,?,?,?)",
				loginId, encoder.encode(PASSWORD), "이름", loginId, role);
		return jdbc.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, loginId);
	}

	long lastId(String table) {
		return jdbc.queryForObject("SELECT MAX(id) FROM " + table, Long.class);
	}

	Cookie csrfCookie(MockHttpSession session) throws Exception {
		var req = get("/api/auth/csrf");
		if (session != null) req.session(session);
		return mvc.perform(req).andReturn().getResponse().getCookie("XSRF-TOKEN");
	}

	/** 실제 로그인. 로그인 응답이 CSRF 쿠키를 지우므로(토큰 교체) 새 토큰을 다시 받는다. */
	Actor login(String loginId) throws Exception {
		Cookie csrf = csrfCookie(null);
		MvcResult result = mvc.perform(post("/api/auth/login").cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue())
				.contentType(MediaType.APPLICATION_JSON).content("{\"loginId\":\"" + loginId + "\",\"password\":\"" + PASSWORD + "\"}"))
				.andExpect(status().isOk()).andReturn();
		MockHttpSession session = (MockHttpSession) result.getRequest().getSession(false);
		long id = jdbc.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, loginId);
		return new Actor(loginId, id, session, csrfCookie(session));
	}

	/** 표의 경로·본문에 있는 {exp} 같은 자리를 실제 id 로 바꾼다. */
	String fill(String text) {
		if (text == null) return null;
		for (var e : ids.entrySet()) text = text.replace("{" + e.getKey() + "}", String.valueOf(e.getValue()));
		return text;
	}

	MockHttpServletRequestBuilder call(String method, String path, String body) {
		MockHttpServletRequestBuilder builder = request(HttpMethod.valueOf(method), fill(path));
		if (body != null && !"GET".equals(method)) builder.contentType(MediaType.APPLICATION_JSON).content(fill(body));
		return builder;
	}

	/** 로그인 세션 + 올바른 CSRF 쿠키·헤더 (브라우저의 정상 요청). */
	MockHttpServletRequestBuilder as(Actor actor, MockHttpServletRequestBuilder builder) {
		return builder.session(actor.session()).cookie(actor.csrf()).header("X-XSRF-TOKEN", actor.csrf().getValue());
	}

	/** 세션 없이 CSRF 만 맞춘 요청. CSRF 403 이 아니라 인증 401 을 보려고 쓴다. */
	MockHttpServletRequestBuilder anonymousWithCsrf(MockHttpServletRequestBuilder builder) throws Exception {
		Cookie csrf = csrfCookie(null);
		return builder.cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue());
	}

	/** A 가 가진 모든 비공개 데이터의 현재 값. 호출 전후로 같으면 아무것도 바뀌지 않은 것이다. */
	String fingerprintOfA() {
		long aId = ids.get("aId");
		return String.join("|",
				jdbc.queryForList("SELECT * FROM experience WHERE user_id=? ORDER BY id", aId).toString(),
				jdbc.queryForList("SELECT ec.* FROM experience_competency ec JOIN experience e ON e.id=ec.experience_id WHERE e.user_id=? ORDER BY 1,2", aId).toString(),
				jdbc.queryForList("SELECT * FROM checkin WHERE user_id=? ORDER BY id", aId).toString(),
				jdbc.queryForList("SELECT * FROM analysis_snapshot WHERE user_id=? ORDER BY id", aId).toString(),
				jdbc.queryForList("SELECT * FROM ai_job WHERE owner_id=? ORDER BY id", aId).toString(),
				jdbc.queryForList("SELECT s.* FROM skill_tag_suggestion s JOIN experience e ON e.id=s.experience_id WHERE e.user_id=? ORDER BY s.id", aId).toString(),
				jdbc.queryForList("SELECT * FROM experiment_proposal WHERE user_id=? ORDER BY id", aId).toString(),
				jdbc.queryForList("SELECT * FROM experiment WHERE owner_id=? ORDER BY id", aId).toString(),
				jdbc.queryForList("SELECT r.* FROM retrospective r JOIN experiment x ON x.id=r.experiment_id WHERE x.owner_id=? ORDER BY r.id", aId).toString(),
				jdbc.queryForList("SELECT * FROM post WHERE author_id=? ORDER BY id", aId).toString(),
				jdbc.queryForList("SELECT * FROM comment WHERE author_id=? ORDER BY id", aId).toString(),
				jdbc.queryForList("SELECT * FROM scrap WHERE user_id=? ORDER BY id", aId).toString(),
				jdbc.queryForList("SELECT * FROM comment WHERE post_id IN (SELECT id FROM post WHERE author_id=?) ORDER BY id", aId).toString(),
				jdbc.queryForList("SELECT * FROM experiment WHERE proposal_id IN (SELECT id FROM experiment_proposal WHERE user_id=?)", aId).toString(),
				jdbc.queryForList("SELECT * FROM share_link WHERE owner_id=? ORDER BY id", aId).toString(),
				jdbc.queryForList("SELECT * FROM application WHERE user_id=? ORDER BY id", aId).toString(),
				jdbc.queryForList("SELECT * FROM user_schedule WHERE user_id=? ORDER BY id", aId).toString(),
				jdbc.queryForList("SELECT * FROM oauth_account WHERE user_id=? ORDER BY id", aId).toString(),
				jdbc.queryForList("SELECT * FROM notification WHERE user_id=? ORDER BY id", aId).toString(),
				fingerprintOf("challenge"), fingerprintOf("job_posting"), fingerprintOf("follow"));
	}

	String fingerprintOf(String table) {
		return jdbc.queryForList("SELECT * FROM " + table).toString();
	}

}
