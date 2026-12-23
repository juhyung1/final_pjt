package com.ssafy.jobslab.domain.posting;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.anonymous;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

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

/**
 * 등록 공고 검색·상세 (JL03). 공고·요구 역량·경험·분석은 테스트마다 넣고 되돌린다.
 * <ul>
 * <li>A 직무1 신입 2099-01-10: 역량1 필수 승인(근거 있음) + 역량3 우대 승인(공백) + 기술(역량1) 우대 승인 + 역량5 검수 전(숨김) → 일치율 2/3</li>
 * <li>B 직무1 경력 2099-01-05: 기술(역량1) 필수 승인 → 일치율 1</li>
 * <li>C 직무2 무관 마감일 없음: 역량2 우대 사람 입력(공백) → 일치율 0</li>
 * <li>D 직무3 무관 2099-01-01: 요구 없음 → 일치율 null</li>
 * <li>E 직무1 2000-01-01 마감</li>
 * </ul>
 * tester 는 역량1 기록만 있고, 관심 직무 1(점수 합 0.6)·2(점수 합 1.6).
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "tester")
class PostingApiTest {

	@Autowired
	MockMvc mockMvc;

	@Autowired
	JdbcTemplate jdbc;

	long a;
	long b;
	long c;
	long d;
	long e;
	long skill;

	@BeforeEach
	void setUp() {
		long tester = insertUser("tester");
		skill = insertSkill("Spring Boot", 1);

		a = insertPosting("백엔드 A", "알파", 1, "NEWCOMER", "2099-01-10");
		requirement(a, 1L, null, "REQUIRED", "AI", "APPROVED", "Java 필수");
		requirement(a, 3L, null, "PREFERRED", "AI", "APPROVED", "협업 경험 우대");
		requirement(a, null, skill, "PREFERRED", "AI", "APPROVED", "Spring Boot 우대");
		requirement(a, 5L, null, "REQUIRED", "AI", "PENDING", "검수 전");
		b = insertPosting("백엔드 B", "베타", 1, "EXPERIENCED", "2099-01-05");
		requirement(b, null, skill, "REQUIRED", "AI", "APPROVED", "Spring Boot 필수");
		c = insertPosting("프론트 C", "감마", 2, "ANY", null);
		requirement(c, 2L, null, "PREFERRED", "HUMAN", null, null);
		d = insertPosting("데이터 D", "델타", 3, "ANY", "2099-01-01");
		e = insertPosting("백엔드 마감 E", "엡실론", 1, "ANY", "2000-01-01");

		long experience = insertExperience(tester);
		jdbc.update("INSERT INTO experience_competency (experience_id, competency_id, level) VALUES (?, 1, 1)",
				experience);
		jdbc.update("INSERT INTO user_interest_role (user_id, job_role_id) VALUES (?, 1), (?, 2)", tester, tester);
		jdbc.update("INSERT INTO analysis_snapshot (user_id, period_start, period_end, input_revision,"
				+ " formula_version, dictionary_version, status) VALUES (?, '2026-11-01', '2026-11-30', 1, 'v1', 'v1',"
				+ " 'CURRENT')", tester);
		long snapshot = jdbc.queryForObject("SELECT MAX(id) FROM analysis_snapshot", Long.class);
		score(snapshot, 1, "0.3000", "0.3000");
		score(snapshot, 2, "0.8000", "0.8000");
		score(snapshot, 3, "0.9000", "0.9000"); // 관심 직무가 아니면 점수가 높아도 뒤
	}

	@Test
	void 기본은_마감_공고를_숨기고_마감_임박순이다() throws Exception {
		mockMvc.perform(get("/api/postings").with(anonymous()))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.content[*].id").value(contains((int) d, (int) b, (int) a, (int) c)))
				.andExpect(jsonPath("$.totalElements").value(4))
				.andExpect(jsonPath("$.content[2].jobRoleName").exists())
				.andExpect(jsonPath("$.content[2].requirements", hasSize(3)))
				.andExpect(jsonPath("$.content[2].matchRate").value(nullValue()));
	}

	@Test
	void includeExpired_면_마감_공고를_맨_뒤에_보인다() throws Exception {
		mockMvc.perform(get("/api/postings").param("includeExpired", "true"))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) d, (int) b, (int) a, (int) c, (int) e)))
				.andExpect(jsonPath("$.content[4].expired").value(true));
	}

	@Test
	void alwaysOpen_이면_마감일이_없는_상시_채용_공고만_보인다() throws Exception {
		mockMvc.perform(get("/api/postings").param("alwaysOpen", "true"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.content[*].id").value(contains((int) c)))
				.andExpect(jsonPath("$.content[0].expiresAt").value(nullValue()))
				.andExpect(jsonPath("$.content[0].expired").value(false))
				.andExpect(jsonPath("$.totalElements").value(1));
		// 보내지 않거나 false 면 거르지 않는다
		mockMvc.perform(get("/api/postings").param("alwaysOpen", "false"))
				.andExpect(jsonPath("$.totalElements").value(4));
	}

	@Test
	void alwaysOpen_은_다른_조건과_함께_AND_로_적용되고_includeExpired_와_충돌하지_않는다() throws Exception {
		// 상시 채용 C 는 직무 2, 경력 무관이다
		mockMvc.perform(get("/api/postings").param("alwaysOpen", "true").param("jobRoleId", "2"))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) c)));
		mockMvc.perform(get("/api/postings").param("alwaysOpen", "true").param("jobRoleId", "1"))
				.andExpect(jsonPath("$.totalElements").value(0));
		mockMvc.perform(get("/api/postings").param("alwaysOpen", "true").param("keyword", "백엔드"))
				.andExpect(jsonPath("$.totalElements").value(0));
		// 마감 공고를 포함해도 마감일이 있는 공고(E)는 상시 채용이 아니라서 나오지 않는다
		mockMvc.perform(get("/api/postings").param("alwaysOpen", "true").param("includeExpired", "true"))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) c)));
	}

	@Test
	void 직무_키워드_경력으로_거른다() throws Exception {
		mockMvc.perform(get("/api/postings").param("jobRoleId", "2"))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) c)));
		mockMvc.perform(get("/api/postings").param("keyword", " 백엔드 "))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) b, (int) a)));
		mockMvc.perform(get("/api/postings").param("keyword", "베타"))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) b)));
		// 신입·경력은 경력 무관(ANY) 공고도 포함한다. 기본 마감순: D(01-01) · A(01-10) · C(마감 없음)
		mockMvc.perform(get("/api/postings").param("career", "NEWCOMER"))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) d, (int) a, (int) c)));
		mockMvc.perform(get("/api/postings").param("career", "EXPERIENCED"))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) d, (int) b, (int) c)));
		mockMvc.perform(get("/api/postings").param("career", "ANY"))
				.andExpect(jsonPath("$.totalElements").value(4));
	}

	@Test
	void 기술은_필수만_또는_전부로_거른다() throws Exception {
		mockMvc.perform(get("/api/postings").param("skillId", String.valueOf(skill)))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) b, (int) a)));
		mockMvc.perform(get("/api/postings").param("skillId", String.valueOf(skill))
				.param("requirementType", "REQUIRED"))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) b)));
	}

	@Test
	void 기술은_우대만으로도_거른다() throws Exception {
		// 기술(Spring Boot)은 A 에서 우대, B 에서 필수. 종류를 각 기술의 요구 종류에 적용한다.
		mockMvc.perform(get("/api/postings").param("skillId", String.valueOf(skill))
				.param("requirementType", "PREFERRED"))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) a)));
		mockMvc.perform(get("/api/postings").param("skillId", String.valueOf(skill))
				.param("requirementType", "ANY"))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) b, (int) a)));
		// 기술 없이 보낸 requirementType 은 거르지 않는다 (기존 규칙).
		mockMvc.perform(get("/api/postings").param("requirementType", "PREFERRED"))
				.andExpect(jsonPath("$.totalElements").value(4));
	}

	@Test
	void 필수와_우대를_함께_고를_수_있다() throws Exception {
		// Spring Boot: A 우대, B 필수, C 는 구분 없음(UNSPECIFIED)
		requirement(c, null, skill, "UNSPECIFIED", "AI", "APPROVED", "Spring Boot 사용");
		String s = String.valueOf(skill);
		// 반복 키와 쉼표 모두 받는다. 구분 없음(C)은 필수·우대를 함께 골라도 빠진다.
		mockMvc.perform(get("/api/postings").param("skillId", s).param("requirementType", "REQUIRED", "PREFERRED"))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) b, (int) a)));
		mockMvc.perform(get("/api/postings").param("skillId", s).param("requirementType", "PREFERRED,REQUIRED"))
				.andExpect(jsonPath("$.totalElements").value(2));
		// 하나만 보내면 기존과 같다. ANY·값 없음·빈 값은 거르지 않아 C 도 나온다.
		mockMvc.perform(get("/api/postings").param("skillId", s).param("requirementType", "REQUIRED"))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) b)));
		mockMvc.perform(get("/api/postings").param("skillId", s).param("requirementType", "PREFERRED"))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) a)));
		mockMvc.perform(get("/api/postings").param("skillId", s))
				.andExpect(jsonPath("$.totalElements").value(3));
		mockMvc.perform(get("/api/postings").param("skillId", s).param("requirementType", ""))
				.andExpect(jsonPath("$.totalElements").value(3));
		// 잘못된 값이 하나라도 섞이면 400
		mockMvc.perform(get("/api/postings").param("skillId", s).param("requirementType", "REQUIRED", "UNSPECIFIED"))
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_REQUIREMENT_TYPE"));
	}

	@Test
	void 필수와_우대_복수_선택은_여러_기술에_기술마다_적용된다() throws Exception {
		long docker = insertSkill("Docker", 1);
		requirement(a, null, docker, "REQUIRED", "AI", "APPROVED", "Docker 필수");
		String both = String.valueOf(skill);
		// A: Spring Boot 우대 + Docker 필수 -> 필수·우대 둘 다 고르면 통과. B 는 Docker 가 없어 빠진다.
		mockMvc.perform(get("/api/postings").param("skillId", both, String.valueOf(docker))
				.param("requirementType", "REQUIRED", "PREFERRED"))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) a)));
		// 필수만이면 Spring Boot 가 A 에서 우대라 빠진다.
		mockMvc.perform(get("/api/postings").param("skillId", both, String.valueOf(docker))
				.param("requirementType", "REQUIRED"))
				.andExpect(jsonPath("$.totalElements").value(0));
	}

	@Test
	void 여러_기술은_모두_요구하는_공고만_남긴다() throws Exception {
		long docker = insertSkill("Docker", 1);
		long kafka = insertSkill("Kafka", 1);
		requirement(a, null, docker, "REQUIRED", "AI", "APPROVED", "Docker 필수");
		requirement(b, null, kafka, "PREFERRED", "AI", "PENDING", "검수 전 Kafka");
		// A: Spring Boot 우대 + Docker 필수, B: Spring Boot 필수만 (둘 중 하나만 가진 공고는 빠진다)
		mockMvc.perform(get("/api/postings").param("skillId", String.valueOf(skill), String.valueOf(docker)))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) a)));
		mockMvc.perform(get("/api/postings").param("skillId", String.valueOf(docker)))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) a)));
		// 종류는 기술마다 적용: 둘 다 필수인 공고는 없다(Spring Boot 는 A 에서 우대)
		mockMvc.perform(get("/api/postings").param("skillId", String.valueOf(skill), String.valueOf(docker))
				.param("requirementType", "REQUIRED")).andExpect(jsonPath("$.totalElements").value(0));
		// 같은 기술을 반복해도 하나로 센다. 확정되지 않은 요구(검수 전)로는 걸리지 않는다.
		mockMvc.perform(get("/api/postings").param("skillId", String.valueOf(docker), String.valueOf(docker)))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) a)));
		mockMvc.perform(get("/api/postings").param("skillId", String.valueOf(skill), String.valueOf(kafka)))
				.andExpect(jsonPath("$.totalElements").value(0));
		// 쉼표로 이어 보내도 받는다. 빈 값은 거르지 않는다.
		mockMvc.perform(get("/api/postings").param("skillId", skill + "," + docker))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) a)));
		mockMvc.perform(get("/api/postings").param("skillId", ""))
				.andExpect(jsonPath("$.totalElements").value(4));
	}

	@Test
	void 기술은_열_개까지만_받는다() throws Exception {
		String[] ten = new String[10];
		for (int i = 0; i < 10; i++) {
			ten[i] = String.valueOf(900 + i);
		}
		mockMvc.perform(get("/api/postings").param("skillId", ten)).andExpect(status().isOk())
				.andExpect(jsonPath("$.totalElements").value(0));
		String[] eleven = new String[11];
		for (int i = 0; i < 11; i++) {
			eleven[i] = String.valueOf(900 + i);
		}
		mockMvc.perform(get("/api/postings").param("skillId", eleven).with(anonymous()))
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("TOO_MANY_SKILLS"));
		// 중복은 하나로 세므로 같은 기술 11번은 통과한다.
		String[] same = new String[11];
		java.util.Arrays.fill(same, String.valueOf(skill));
		mockMvc.perform(get("/api/postings").param("skillId", same)).andExpect(status().isOk());
	}

	@Test
	void 공백_역량을_요구하는_공고만() throws Exception {
		mockMvc.perform(get("/api/postings").param("gapOnly", "true"))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) a, (int) c)));
	}

	@Test
	void 추천순은_점수_높은_관심_직무_먼저_그다음_근거_일치율() throws Exception {
		mockMvc.perform(get("/api/postings").param("sort", "recommended"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.content[*].id").value(contains((int) c, (int) b, (int) a, (int) d)))
				.andExpect(jsonPath("$.content[*].matchRate").value(contains(0.0, 1.0, 0.667, null)));
		mockMvc.perform(get("/api/postings").param("sort", "recommended").param("page", "1").param("size", "3"))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) d)))
				.andExpect(jsonPath("$.totalElements").value(4));
	}

	@Test
	void 추천순은_근거가_살아_있으면_더_최근_분석의_점수를_쓴다() throws Exception {
		newerSnapshotWithEvidence();
		mockMvc.perform(get("/api/postings").param("sort", "recommended"))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) b, (int) a, (int) c, (int) d)));
	}

	@Test
	void 추천순은_근거가_지워진_분석의_점수를_쓰지_않는다() throws Exception {
		// 근거 삭제는 저장 상태를 STALE 로만 바꾼다. 원본이 없는 근거가 있으면 그 분석을 건너뛰고 앞 분석 점수를 쓴다
		long newer = newerSnapshotWithEvidence();
		jdbc.update("INSERT INTO analysis_evidence (snapshot_id, source_type, source_id, source_revision)"
				+ " VALUES (?, 'CHECKIN', 987654, 1)", newer);
		mockMvc.perform(get("/api/postings").param("sort", "recommended"))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) c, (int) b, (int) a, (int) d)));
	}

	/** 백엔드 점수가 높은 더 최근 분석. 근거는 살아 있는 경험 하나. 한 테스트에서 추천순을 두 번 부르면 MyBatis 캐시가 첫 결과를 돌려줘서 나눴다. */
	long newerSnapshotWithEvidence() {
		long tester = jdbc.queryForObject("SELECT id FROM users WHERE login_id = 'tester'", Long.class);
		long experience = jdbc.queryForObject("SELECT MAX(id) FROM experience", Long.class);
		jdbc.update("INSERT INTO analysis_snapshot (user_id, period_start, period_end, input_revision,"
				+ " formula_version, dictionary_version, status) VALUES (?, '2026-11-01', '2026-11-30', 1, 'v1', 'v1',"
				+ " 'STALE')", tester);
		long newer = jdbc.queryForObject("SELECT MAX(id) FROM analysis_snapshot", Long.class);
		score(newer, 1, "0.9000", "0.9000");
		score(newer, 2, "0.1000", "0.1000");
		jdbc.update("INSERT INTO analysis_evidence (snapshot_id, source_type, source_id, source_revision)"
				+ " VALUES (?, 'EXPERIENCE', ?, 1)", newer, experience);
		return newer;
	}

	@Test
	void 역량_필터는_그_역량이나_그_역량의_기술을_확정된_요구로_가진_공고만() throws Exception {
		// 역량 1: a 는 역량을 직접, b 는 역량 1 의 기술(Spring Boot)로 요구한다
		mockMvc.perform(get("/api/postings").param("competencyId", "1").with(anonymous()))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.content[*].id").value(contains((int) b, (int) a)));
		// 사람이 넣은 요구(검수 상태 없음)도 확정이다
		mockMvc.perform(get("/api/postings").param("competencyId", "2").with(anonymous()))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) c)));
		// 검수 전(PENDING) 요구만 있는 역량은 나오지 않는다
		mockMvc.perform(get("/api/postings").param("competencyId", "5").with(anonymous()))
				.andExpect(jsonPath("$.totalElements").value(0));
		// 다른 조건과 함께 쓴다
		mockMvc.perform(get("/api/postings").param("competencyId", "1").param("keyword", "알파").with(anonymous()))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) a)));
	}

	@Test
	void 최신_등록순과_페이지() throws Exception {
		mockMvc.perform(get("/api/postings").param("sort", "latest"))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) d, (int) c, (int) b, (int) a)));
		mockMvc.perform(get("/api/postings").param("page", "1").param("size", "2"))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) a, (int) c)))
				.andExpect(jsonPath("$.page").value(1))
				.andExpect(jsonPath("$.totalElements").value(4));
	}

	@Test
	void 비회원은_추천순과_gapOnly_가_401() throws Exception {
		mockMvc.perform(get("/api/postings").param("sort", "recommended").with(anonymous()))
				.andExpect(status().isUnauthorized());
		mockMvc.perform(get("/api/postings").param("gapOnly", "true").with(anonymous()))
				.andExpect(status().isUnauthorized());
	}

	@Test
	void 잘못된_값은_400() throws Exception {
		mockMvc.perform(get("/api/postings").param("sort", "popular").with(anonymous()))
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_SORT"));
		mockMvc.perform(get("/api/postings").param("career", "JUNIOR"))
				.andExpect(jsonPath("$.code").value("INVALID_CAREER"));
		mockMvc.perform(get("/api/postings").param("requirementType", "UNSPECIFIED"))
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_REQUIREMENT_TYPE"));
		mockMvc.perform(get("/api/postings").param("size", "51"))
				.andExpect(jsonPath("$.code").value("INVALID_PAGE"));
		// 곱이 int 를 넘으면 음수 OFFSET(500) 대신 400
		mockMvc.perform(get("/api/postings").param("page", "2147483647").param("size", "2"))
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_PAGE"));
	}

	@Test
	void 상세는_확정된_요구_역량과_인용_문장을_준다() throws Exception {
		mockMvc.perform(get("/api/postings/{id}", a).with(anonymous()))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.title").value("백엔드 A"))
				.andExpect(jsonPath("$.body").value("본문"))
				.andExpect(jsonPath("$.requirements[*].quote")
						.value(contains("Java 필수", "협업 경험 우대", "Spring Boot 우대")))
				.andExpect(jsonPath("$.requirements[2].skillName").value("Spring Boot"))
				.andExpect(jsonPath("$.requirements[2].competencyId").value(1));
	}

	@Test
	void 마감_공고도_상세는_보이고_없으면_404() throws Exception {
		mockMvc.perform(get("/api/postings/{id}", e)).andExpect(status().isOk())
				.andExpect(jsonPath("$.expired").value(true));
		mockMvc.perform(get("/api/postings/{id}", 999999)).andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("POSTING_NOT_FOUND"));
	}

	long insertUser(String loginId) {
		jdbc.update("INSERT INTO users (login_id, password_hash, name, nickname) VALUES (?, 'x', ?, ?)", loginId,
				loginId, loginId);
		return jdbc.queryForObject("SELECT id FROM users WHERE login_id = ?", Long.class, loginId);
	}

	long insertPosting(String title, String company, long jobRoleId, String career, String expiresAt) {
		jdbc.update("INSERT INTO job_posting (provider, title, company, job_role_id, career_condition, expires_at,"
				+ " body) VALUES ('MANUAL', ?, ?, ?, ?, ?, '본문')", title, company, jobRoleId, career,
				expiresAt == null ? null : java.sql.Date.valueOf(expiresAt));
		return jdbc.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
	}

	long insertSkill(String name, long competencyId) {
		jdbc.update("INSERT INTO skill (competency_id, name) VALUES (?, ?)", competencyId, name);
		return jdbc.queryForObject("SELECT id FROM skill WHERE name = ?", Long.class, name);
	}

	void requirement(long postingId, Long competencyId, Long skillId, String type, String extractedBy,
			String reviewStatus, String quote) {
		jdbc.update("INSERT INTO posting_requirement (posting_id, competency_id, skill_id, requirement_type,"
				+ " extracted_by, review_status, quote) VALUES (?, ?, ?, ?, ?, ?, ?)", postingId, competencyId,
				skillId, type, extractedBy, reviewStatus, quote);
	}

	long insertExperience(long userId) {
		jdbc.update("INSERT INTO experience (user_id, done_date, type, task) VALUES (?, '2026-11-02', 'PROJECT',"
				+ " '테스트 경험')", userId);
		return jdbc.queryForObject("SELECT MAX(id) FROM experience", Long.class);
	}

	void score(long snapshotId, long jobRoleId, String experience, String preference) {
		jdbc.update("INSERT INTO analysis_score (snapshot_id, job_role_id, experience_score, preference_score)"
				+ " VALUES (?, ?, ?, ?)", snapshotId, jobRoleId, new java.math.BigDecimal(experience),
				new java.math.BigDecimal(preference));
	}

}
