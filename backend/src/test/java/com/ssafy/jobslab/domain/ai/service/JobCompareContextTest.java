package com.ssafy.jobslab.domain.ai.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.ai.service.JobCompareContext.Input;
import com.ssafy.jobslab.global.error.ApiException;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** 직무 비교 근거 컨텍스트: 정렬, id 형식, 개수 상한, 평가용·미승인 제외, 빈 직무, 재현성, 글자 자르기. */
@SpringBootTest
@ActiveProfiles("test")
@Transactional
class JobCompareContextTest {

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	JobCompareContext context;

	@Autowired
	ObjectMapper objectMapper;

	@Test
	void 큰_id를_앞에_넣어도_작은_id가_a다() {
		long r1 = role("비교A");
		long r2 = role("비교B");
		Input in = context.build(Math.max(r1, r2), Math.min(r1, r2));

		assertThat(in.jobRoles()).extracting(JobCompareContext.RoleRef::key).containsExactly("a", "b");
		assertThat(in.jobRoles().get(0).id()).isEqualTo(Math.min(r1, r2));
		assertThat(in.jobRoles().get(1).id()).isEqualTo(Math.max(r1, r2));
	}

	@Test
	void 같은_직무면_400_없는_직무면_404다() {
		long r1 = role("비교A");
		assertThatThrownBy(() -> context.build(r1, r1)).isInstanceOf(ApiException.class)
				.hasMessageContaining("서로 다른");
		assertThatThrownBy(() -> context.build(r1, 999_999L)).isInstanceOf(ApiException.class)
				.hasFieldOrPropertyWithValue("status", HttpStatus.NOT_FOUND)
				.hasFieldOrPropertyWithValue("code", "JOB_ROLE_NOT_FOUND");
	}

	@Test
	void 근거_id는_접두어와_숫자이고_JSON_구조를_따른다() {
		long r1 = role("비교A");
		long r2 = role("비교B");
		long ncs = ncs(r1, "NC1", "단위", "정의");
		long base = baseline(r1, "기초", "요소");
		long req = requirement(posting(r1, "NONE"), "REQUIRED", "필수 문장", "APPROVED");

		Input in = context.build(r1, r2);

		assertThat(in.allowedIdsByRole().get("a")).containsExactly("NCS-" + ncs, "BASE-" + base, "REQ-" + req);
		assertThat(in.allowedIdsByRole().get("b")).isEmpty();
		JsonNode root = objectMapper.readTree(in.inputJson());
		assertThat(root.get("aspects")).hasSize(3);
		assertThat(root.get("aspects").get(0).get("key").asText()).isEqualTo("WORK");
		JsonNode ev = root.get("roles").get(0).get("evidence");
		assertThat(ev.get(0).get("type").asText()).isEqualTo("NCS");
		assertThat(ev.get(0).get("title").asText()).isEqualTo("단위");
		assertThat(ev.get(2).get("requirementType").asText()).isEqualTo("REQUIRED");
	}

	@Test
	void 개수_상한은_NCS_8_BASE_10_REQ_8이다() {
		long r1 = role("비교A");
		long r2 = role("비교B");
		for (int i = 0; i < 12; i++) {
			ncs(r1, "NC" + i, "단위" + i, "정의");
			baseline(r1, "기초" + i, "요소");
		}
		for (int i = 0; i < 12; i++) { // 공고당 2개 제한에 걸리지 않게 공고를 나눈다
			requirement(posting(r1, "NONE"), i < 3 ? "PREFERRED" : "REQUIRED", "문장" + i, "APPROVED");
		}

		List<String> ids = List.copyOf(context.build(r1, r2).allowedIdsByRole().get("a"));

		assertThat(ids.stream().filter(s -> s.startsWith("NCS-"))).hasSize(8);
		assertThat(ids.stream().filter(s -> s.startsWith("BASE-"))).hasSize(10);
		assertThat(ids.stream().filter(s -> s.startsWith("REQ-"))).hasSize(8);
	}

	@Test
	void 필수_요구가_우선이다() {
		long r1 = role("비교A");
		long r2 = role("비교B");
		long p = posting(r1, "NONE");
		long pref = requirement(p, "PREFERRED", "우대", "APPROVED");
		long req = requirement(p, "REQUIRED", "필수", "EDITED");

		assertThat(context.build(r1, r2).allowedIdsByRole().get("a")).containsExactly("REQ-" + req, "REQ-" + pref);
	}

	@Test
	void 평가용_공고의_요구_문장은_빠진다() {
		long r1 = role("비교A");
		long r2 = role("비교B");
		long ok = requirement(posting(r1, "TUNE"), "REQUIRED", "조정용", "APPROVED");
		requirement(posting(r1, "EVAL"), "REQUIRED", "평가용", "APPROVED");

		assertThat(context.build(r1, r2).allowedIdsByRole().get("a")).containsExactly("REQ-" + ok);
	}

	@Test
	void 승인되지_않은_요구_문장은_빠진다() {
		long r1 = role("비교A");
		long r2 = role("비교B");
		long p = posting(r1, "NONE");
		requirement(p, "REQUIRED", "대기", "PENDING");
		requirement(p, "REQUIRED", "반려", "REJECTED");
		long ok = requirement(p, "REQUIRED", "승인", "APPROVED");

		assertThat(context.build(r1, r2).allowedIdsByRole().get("a")).containsExactly("REQ-" + ok);
	}

	@Test
	void 기술_이름이_없는_요구_문장은_빠진다() {
		long r1 = role("비교A");
		long r2 = role("비교B");
		long p = posting(r1, "NONE");
		jdbc.update("INSERT INTO posting_requirement (posting_id, competency_id, requirement_type, quote, extracted_by,"
				+ " review_status) VALUES (?, ?, 'REQUIRED', '토스페이 결제 서비스', 'AI', 'APPROVED')", p, anyCompetency());
		long ok = requirement(p, "REQUIRED", "Java 능숙", "APPROVED");

		assertThat(context.build(r1, r2).allowedIdsByRole().get("a")).containsExactly("REQ-" + ok);
	}

	@Test
	void 같은_기술은_직무_안에서_한_번만_나온다() {
		long r1 = role("비교A");
		long r2 = role("비교B");
		long skill = skill("Spring");
		long first = requirementWithSkill(posting(r1, "NONE"), "REQUIRED", "Spring 경험", skill);
		requirementWithSkill(posting(r1, "NONE"), "REQUIRED", "Spring 우대", skill);

		assertThat(context.build(r1, r2).allowedIdsByRole().get("a")).containsExactly("REQ-" + first);
	}

	@Test
	void 공고당_2개까지만_고른다() {
		long r1 = role("비교A");
		long r2 = role("비교B");
		long p = posting(r1, "NONE");
		long a = requirement(p, "REQUIRED", "문장1", "APPROVED");
		long b = requirement(p, "REQUIRED", "문장2", "APPROVED");
		requirement(p, "REQUIRED", "문장3", "APPROVED");

		assertThat(context.build(r1, r2).allowedIdsByRole().get("a")).containsExactly("REQ-" + a, "REQ-" + b);
	}

	@Test
	void REQ의_title은_기술_이름이다() {
		long r1 = role("비교A");
		long r2 = role("비교B");
		requirementWithSkill(posting(r1, "NONE"), "REQUIRED", "문장", skill("Kotlin"));

		JsonNode ev = objectMapper.readTree(context.build(r1, r2).inputJson()).get("roles").get(0).get("evidence");
		assertThat(ev.get(0).get("title").asText()).isEqualTo("Kotlin");
		assertThat(ev.get(0).get("text").asText()).isEqualTo("문장");
	}

	@Test
	void 근거가_없는_직무는_emptyRoleKeys에_표시한다() {
		long r1 = role("비교A");
		long r2 = role("비교B");
		baseline(r2, "기초", "요소");

		assertThat(context.build(r1, r2).emptyRoleKeys()).containsExactly("a");
		// 같은 트랜잭션에서 같은 쿼리는 MyBatis 1차 캐시가 돌려주므로, 둘 다 근거가 있는 다른 직무 쌍으로 확인한다
		long r3 = role("비교C");
		baseline(r3, "기초", "요소");
		assertThat(context.build(r2, r3).emptyRoleKeys()).isEmpty();
	}

	@Test
	void aspects는_정해진_키_순서의_문자열로_직렬화된다() {
		long r1 = role("비교A");
		long r2 = role("비교B");

		assertThat(context.build(r1, r2).inputJson()).startsWith("{\"aspects\":[{\"key\":\"WORK\",\"label\":\"하는 일\"},"
				+ "{\"key\":\"COMPETENCY\",\"label\":\"필요한 역량\"},"
				+ "{\"key\":\"POSTING\",\"label\":\"공고가 요구하는 것\"}],\"roles\":");
	}

	@Test
	void 같은_입력이면_JSON이_완전히_같다() {
		long r1 = role("비교A");
		long r2 = role("비교B");
		ncs(r1, "NC1", "단위", "정의");
		baseline(r2, "기초", "요소");
		requirement(posting(r2, "NONE"), "REQUIRED", "문장", "APPROVED");

		String first = context.build(r1, r2).inputJson();
		assertThat(context.build(r1, r2).inputJson()).isEqualTo(first);
		assertThat(context.build(r2, r1).inputJson()).isEqualTo(first);
	}

	@Test
	void text는_200자를_넘으면_잘린다() {
		long r1 = role("비교A");
		long r2 = role("비교B");
		requirement(posting(r1, "NONE"), "REQUIRED", "가".repeat(250), "APPROVED");

		JsonNode ev = objectMapper.readTree(context.build(r1, r2).inputJson()).get("roles").get(0).get("evidence");
		String text = ev.get(0).get("text").asText();
		assertThat(text).isEqualTo("가".repeat(200) + "…");
	}

	long role(String name) {
		jdbc.update("INSERT INTO job_role (name, baseline_type) VALUES (?, 'NCS')", name + System.nanoTime());
		return jdbc.queryForObject("SELECT MAX(id) FROM job_role", Long.class);
	}

	long ncs(long roleId, String code, String unitName, String definition) {
		jdbc.update("INSERT INTO ncs_unit (ncs_code, sub_class_name, unit_name, definition, version, base_date)"
				+ " VALUES (?, '분류', ?, ?, 'v1', CURRENT_DATE)", code + System.nanoTime(), unitName, definition);
		long ncsId = jdbc.queryForObject("SELECT MAX(id) FROM ncs_unit", Long.class);
		jdbc.update("INSERT INTO competency (ncs_unit_id, display_name, dictionary_version) VALUES (?, '역량', 'v1')",
				ncsId);
		long compId = jdbc.queryForObject("SELECT MAX(id) FROM competency", Long.class);
		jdbc.update("INSERT INTO role_competency (job_role_id, competency_id) VALUES (?, ?)", roleId, compId);
		return ncsId;
	}

	long baseline(long roleId, String unitName, String element) {
		jdbc.update("INSERT INTO baseline_job_ability (job_role_id, occupation_name, unit_name, element_name,"
				+ " baseline_type, source, base_date) VALUES (?, '직업', ?, ?, 'NCS', '테스트', CURRENT_DATE)", roleId,
				unitName, element);
		return jdbc.queryForObject("SELECT MAX(id) FROM baseline_job_ability", Long.class);
	}

	long posting(long roleId, String split) {
		jdbc.update("INSERT INTO job_posting (provider, title, company, job_role_id, career_condition, eval_split, body)"
				+ " VALUES ('MANUAL', '테스트 공고', '테스트', ?, 'ANY', ?, '본문')", roleId, split);
		return jdbc.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
	}

	long anyCompetency() {
		return jdbc.queryForObject("SELECT MIN(id) FROM competency", Long.class);
	}

	long skill(String name) {
		jdbc.update("INSERT INTO skill (competency_id, name) VALUES (?, ?)", anyCompetency(), name);
		return jdbc.queryForObject("SELECT MAX(id) FROM skill", Long.class);
	}

	long requirementWithSkill(long postingId, String type, String quote, long skillId) {
		jdbc.update("INSERT INTO posting_requirement (posting_id, competency_id, skill_id, requirement_type, quote,"
				+ " extracted_by, review_status) VALUES (?, ?, ?, ?, ?, 'AI', 'APPROVED')", postingId,
				anyCompetency(), skillId, type, quote);
		return jdbc.queryForObject("SELECT MAX(id) FROM posting_requirement", Long.class);
	}

	/** 기술 이름이 있는 요구 문장(기술은 문장마다 새로 만든다). */
	long requirement(long postingId, String type, String quote, String status) {
		long competency = anyCompetency();
		long skillId = skill("기술" + System.nanoTime());
		jdbc.update("INSERT INTO posting_requirement (posting_id, competency_id, skill_id, requirement_type, quote,"
				+ " extracted_by, review_status) VALUES (?, ?, ?, ?, ?, 'AI', ?)", postingId, competency, skillId, type,
				quote, status);
		return jdbc.queryForObject("SELECT MAX(id) FROM posting_requirement", Long.class);
	}

}
