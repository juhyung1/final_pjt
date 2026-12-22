package com.ssafy.jobslab.domain.ai.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.ai.mapper.AssistantPostingMapper;
import com.ssafy.jobslab.domain.ai.mapper.JobCompareMapper;
import com.ssafy.jobslab.domain.job.mapper.JobRoleMapper;
import com.ssafy.jobslab.global.client.ai.AiProperties;

import tools.jackson.databind.ObjectMapper;

/**
 * 공고 질문(2단계)의 SQL 개수와 도우미 입력 근거. H2 에서 돈다.
 * 오늘은 2026-12-21 로 고정한다. 공개 자료 규칙: 평가용(EVAL) 공고·마감된 공고·확정되지 않은 요구(PENDING·EXCLUDED)는 세지 않는다.
 * <pre>
 * 공고 P1 백엔드 에이회사 12-31   Kafka 필수(승인)·Kafka 우대(승인, 같은 공고) · Redis 필수
 * 공고 P2 백엔드 비회사   상시     Kafka 우대(수정)
 * 공고 P3 프론트엔드 에이회사 12-21(오늘) Kafka 필수(승인)
 * 공고 P4 백엔드 마감 12-20       Kafka 필수 → 마감이라 제외
 * 공고 P5 백엔드 EVAL 공고        Kafka 필수 → 평가용이라 제외
 * 공고 P6 백엔드                  Kafka 대기(PENDING) → 확정 아님
 * 공고 P7 백엔드                  Kafka 제외(EXCLUDED) → 확정 아님
 * 공고 P8 백엔드                  Kafka 기타(사람이 넣고 검수 상태 없음) → 확정
 * </pre>
 */
@SpringBootTest
@ActiveProfiles("test")
@Transactional
class AssistantPostingSourcesTest {

	static final LocalDate TODAY = LocalDate.of(2026, 12, 21);
	static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-21T03:00:00Z"), ZoneId.of("Asia/Seoul"));

	@Autowired
	JdbcTemplate jdbc;
	@Autowired
	AssistantPostingMapper mapper;
	@Autowired
	JobRoleMapper roles;
	@Autowired
	JobCompareMapper evidence;
	@Autowired
	ObjectMapper json;

	long kafka;
	long redis;
	long haskell;
	long p1, p2, p3, p8;
	long p1KafkaRequired, p2Kafka, p3Kafka, p8Kafka;

	@BeforeEach
	void data() {
		kafka = skill("Kafka", "카프카");
		redis = skill("Redis", null);
		haskell = skill("Haskell", null);
		p1 = posting("에이회사", "백엔드 Kafka 플랫폼", 1, "2026-12-31", "TUNE");
		p2 = posting("비회사", "서버 개발자", 1, null, "NONE");
		p3 = posting("에이회사", "프론트 개발자", 2, "2026-12-21", "NONE");
		long p4 = posting("마감회사", "마감된 공고", 1, "2026-12-20", "NONE");
		long p5 = posting("평가회사", "평가용 공고", 1, "2026-12-31", "EVAL");
		long p6 = posting("대기회사", "대기 공고", 1, null, "NONE");
		long p7 = posting("제외회사", "제외 공고", 1, null, "NONE");
		p8 = posting("사람회사", "사람이 넣은 공고", 1, null, "NONE");
		p1KafkaRequired = requirement(p1, kafka, "REQUIRED", "AI", "APPROVED", "Kafka 운영 경험이 필요합니다");
		requirement(p1, kafka, "PREFERRED", "AI", "APPROVED", "Kafka 튜닝 경험이면 좋습니다");
		requirement(p1, redis, "REQUIRED", "AI", "APPROVED", "Redis 캐시를 다뤄 봤어야 합니다");
		p2Kafka = requirement(p2, kafka, "PREFERRED", "AI", "EDITED", "Kafka를 다뤄 봤다면 우대합니다");
		p3Kafka = requirement(p3, kafka, "REQUIRED", "AI", "APPROVED", "Kafka 기반 이벤트 처리 경험");
		requirement(p4, kafka, "REQUIRED", "AI", "APPROVED", "마감된 공고의 Kafka 요구");
		requirement(p5, kafka, "REQUIRED", "AI", "APPROVED", "평가용 공고의 Kafka 요구");
		requirement(p6, kafka, "REQUIRED", "AI", "PENDING", "대기 중인 Kafka 요구");
		requirement(p7, kafka, "REQUIRED", "AI", "EXCLUDED", "제외된 Kafka 요구");
		p8Kafka = requirement(p8, kafka, "ANY", "HUMAN", null, "Kafka 경험 무관하게 환영");
	}

	private AssistantPrompt prompt() {
		var properties = new AiProperties("k", null, "m", null, null, null, null, null, null, null);
		return new AssistantPrompt(roles, evidence, new AssistantPostingSearch(mapper, CLOCK), json,
				mock(AssistantSettingService.class), properties);
	}

	// ------------------------------------------------------------ SQL 개수

	@Test
	void 기술_공고_수는_평가용_마감_미확정을_빼고_공고를_한_번만_센다() {
		var all = mapper.countSkillPostings(kafka, null, TODAY, null);

		// P1(필수·우대 둘 다 있어도 필수 하나로), P2 우대, P3 필수(마감일이 오늘이면 아직 열려 있다), P8 기타
		assertThat(all.total()).isEqualTo(4);
		assertThat(all.required()).isEqualTo(2);
		assertThat(all.preferred()).isEqualTo(1);
		assertThat(all.other()).isEqualTo(1);
		// 따로 센 값과 같다: 확정된 Kafka 요구가 있는 평가용 아닌 열린 공고 수
		assertThat(jdbc.queryForObject("SELECT COUNT(DISTINCT jp.id) FROM job_posting jp JOIN posting_requirement pr ON pr.posting_id = jp.id"
				+ " WHERE pr.skill_id = ? AND jp.eval_split <> 'EVAL' AND (jp.expires_at IS NULL OR jp.expires_at >= DATE '2026-12-21')"
				+ " AND (pr.review_status IN ('APPROVED','EDITED') OR (pr.extracted_by = 'HUMAN' AND pr.review_status IS NULL))",
				Long.class, kafka)).isEqualTo(all.total());
	}

	@Test
	void 직무로_좁힌_기술_공고_수() {
		var backend = mapper.countSkillPostings(kafka, 1L, TODAY, null);
		assertThat(backend.total()).isEqualTo(3);
		assertThat(backend.required()).isEqualTo(1);
		assertThat(backend.preferred()).isEqualTo(1);
		assertThat(backend.other()).isEqualTo(1);
		assertThat(mapper.countSkillPostings(kafka, 2L, TODAY, null).total()).isEqualTo(1);
		assertThat(mapper.countSkillPostings(kafka, 3L, TODAY, null).total()).isZero();
	}

	@Test
	void 날짜가_바뀌면_마감된_공고가_빠진다() {
		// 12-22 이면 P3(12-21 마감)도 닫힌다. 개수를 저장하지 않고 질문마다 세므로 바로 반영된다.
		assertThat(mapper.countSkillPostings(kafka, null, TODAY.plusDays(1), null).total()).isEqualTo(3);
	}

	@Test
	void 없는_기술은_0건이다() {
		var none = mapper.countSkillPostings(haskell, null, TODAY, null);
		assertThat(none.total()).isZero();
		assertThat(none.required()).isZero();
		assertThat(none.other()).isZero();
	}

	@Test
	void 예시는_필수_먼저_마감_가까운_순_상시_뒤_공고당_한_줄이다() {
		var rows = mapper.findSkillExamples(kafka, null, TODAY, 3, null);

		// 필수: P3(12-21) → P1(12-31, 같은 공고의 우대 줄은 빠진다) → 우대 P2(상시)
		assertThat(rows).extracting(r -> r.postingId()).containsExactly(p3, p1, p2);
		assertThat(rows).extracting(r -> r.requirementId()).containsExactly(p3Kafka, p1KafkaRequired, p2Kafka);
		assertThat(rows.get(1).quote()).isEqualTo("Kafka 운영 경험이 필요합니다");
		assertThat(rows.get(1).company()).isEqualTo("에이회사");
		assertThat(rows.get(2).expiresAt()).isNull();
		assertThat(mapper.findSkillExamples(kafka, null, TODAY, 10, null)).extracting(r -> r.postingId())
				.containsExactly(p3, p1, p2, p8);
	}

	@Test
	void 회사_공고는_공개_열린_공고만_세고_기술_이름을_붙인다() {
		assertThat(mapper.findPublicCompanies()).contains("에이회사", "마감회사").doesNotContain("평가회사");
		assertThat(mapper.countCompanyPostings("에이회사", TODAY, null)).isEqualTo(2);
		assertThat(mapper.countCompanyPostings("마감회사", TODAY, null)).isZero();
		assertThat(mapper.countCompanyPostings("평가회사", TODAY, null)).isZero();

		var rows = mapper.findCompanyPostings("에이회사", TODAY, 3, null);
		assertThat(rows).extracting(r -> r.postingId()).containsExactly(p3, p1);
		assertThat(rows.get(1).jobRoleName()).isEqualTo("백엔드");
		assertThat(mapper.findPostingSkillNames(p1, 5)).containsExactly("Kafka", "Redis");
	}

	@Test
	void 직무_공고_수() {
		// P1 P2 P6 P7 P8 (P4 는 마감, P5 는 평가용)
		assertThat(mapper.countRolePostings(1, TODAY, null)).isEqualTo(5);
		assertThat(mapper.countRolePostings(2, TODAY, null)).isEqualTo(1);
	}

	@Test
	void 경력_조건을_말하면_그_조건과_경력_무관_공고만_센다() {
		// 시드 공고는 모두 경력 무관(ANY)이다. P1 만 경력(EXPERIENCED)으로 바꾸면 신입 질문에서는 빠진다.
		jdbc.update("UPDATE job_posting SET career_condition = 'EXPERIENCED' WHERE id = ?", p1);
		assertThat(mapper.countRolePostings(1, TODAY, "NEWCOMER")).isEqualTo(4);
		assertThat(mapper.countRolePostings(1, TODAY, "EXPERIENCED")).isEqualTo(5);
		assertThat(mapper.countSkillPostings(kafka, null, TODAY, "NEWCOMER").total()).isEqualTo(3);
		assertThat(mapper.countCompanyPostings("에이회사", TODAY, "NEWCOMER")).isEqualTo(1);
	}

	@Test
	void 질문의_경력_조건과_근거_글의_범위() {
		assertThat(AssistantPostingSearch.matchCareer("신입이 지원할 수 있는 프론트엔드 공고 있어?")).isEqualTo("NEWCOMER");
		assertThat(AssistantPostingSearch.matchCareer("경력직 백엔드 공고 몇 개야?")).isEqualTo("EXPERIENCED");
		assertThat(AssistantPostingSearch.matchCareer("경력 무관 공고 있어?")).isNull();
		assertThat(AssistantPostingSearch.matchCareer("신입이나 경력 상관없이 Kafka 공고")).isNull();
		assertThat(AssistantPostingSearch.matchCareer("Kafka 공고 몇 개야?")).isNull();
		// 부정·무관 말: "경력"이 들어 있어도 경력자 질문이 아니다(Codex 지적).
		assertThat(AssistantPostingSearch.matchCareer("경력이 없어도 지원할 수 있는 백엔드 공고 있어?")).isEqualTo("NEWCOMER");
		assertThat(AssistantPostingSearch.matchCareer("경력 없이 갈 수 있는 공고")).isEqualTo("NEWCOMER");
		assertThat(AssistantPostingSearch.matchCareer("무경력 프론트엔드 공고")).isEqualTo("NEWCOMER");
		assertThat(AssistantPostingSearch.matchCareer("경력 필요 없는 데이터 공고")).isEqualTo("NEWCOMER");
		assertThat(AssistantPostingSearch.matchCareer("경력 상관없이 지원할 수 있는 공고")).isNull();
		assertThat(AssistantPostingSearch.matchCareer("경력과 관계없이 볼 수 있는 Kafka 공고")).isNull();
		assertThat(AssistantPostingSearch.scope("NEWCOMER")).isEqualTo("신입이 지원할 수 있는(경력 무관 포함) 공개 공고");
		assertThat(AssistantPostingSearch.scope(null)).isEqualTo("지원할 수 있는 공개 공고");
	}

	// ------------------------------------------------------------ 도우미 입력(build)

	@Test
	void 기술_질문은_개수_근거와_예시_요구를_넣고_기본_직무_묶음은_넣지_않는다() {
		var input = prompt().build("카프카를 요구하는 공고가 몇 개야?");

		var count = input.sources().get("COUNT-SKILL-" + kafka);
		assertThat(count.text()).isEqualTo("2026년 12월 21일 기준 지원할 수 있는 공개 공고 중 요구 기술이 Kafka인 공고는 4건이다(필수 2건, 우대 1건, 기타 1건).");
		assertThat(count.to()).isEqualTo("/postings");
		// 글에 적힌 숫자는 SQL 로 센 값과 같다
		var all = mapper.countSkillPostings(kafka, null, TODAY, null);
		assertThat(NumericClaims.numbersIn(count.text()).stream().map(java.math.BigDecimal::longValue).toList())
				.contains(all.total(), all.required(), all.preferred(), all.other());
		var example = input.sources().get("REQ-" + p3Kafka);
		assertThat(example.label()).isEqualTo("에이회사 · 프론트 개발자");
		assertThat(example.text()).isEqualTo("[필수] Kafka 기반 이벤트 처리 경험");
		assertThat(example.to()).isEqualTo("/postings/" + p3);
		assertThat(input.sources().get("REQ-" + p2Kafka).text()).startsWith("[우대] ");
		// 마감·평가용·미확정 공고의 문장은 들어가지 않는다
		assertThat(input.inputJson()).doesNotContain("마감된 공고의 Kafka", "평가용 공고의 Kafka", "대기 중인 Kafka", "제외된 Kafka");
		// 직무를 말하지 않았고 기술을 찾았으니 기본 직무 묶음(ROLE-)은 없고 안내는 그대로다
		assertThat(input.sources().keySet()).noneMatch(id -> id.startsWith("ROLE-") || id.startsWith("NCS-") || id.startsWith("BASE-"));
		assertThat(input.sources().keySet()).contains("GUIDE-RECORD", "GUIDE-POSTING", "GUIDE-LIMIT");
	}

	@Test
	void 직무와_기술을_함께_물으면_직무별_개수와_직무_자료도_넣는다() {
		var input = prompt().build("백엔드에서 Kafka 요구하는 공고 몇 개야?");

		assertThat(input.sources().get("COUNT-SKILL-" + kafka + "-ROLE-1").text()).isEqualTo(
				"2026년 12월 21일 기준 지원할 수 있는 공개 공고 중 백엔드 직무에서 요구 기술이 Kafka인 공고는 3건이다(필수 1건, 우대 1건, 기타 1건).");
		assertThat(input.sources()).containsKey("COUNT-SKILL-" + kafka);
		assertThat(input.sources()).containsKey("ROLE-1");
		// 직무를 하나만 말했으니 예시도 그 직무 공고에서만 고른다(프론트엔드 P3 는 빠진다)
		assertThat(input.sources()).containsKeys("REQ-" + p1KafkaRequired, "REQ-" + p2Kafka).doesNotContainKey("REQ-" + p3Kafka);
		assertThat(input.sources()).doesNotContainKey("ROLE-2");
	}

	@Test
	void 회사_질문은_회사_공고_수와_공고별_근거를_넣는다() {
		var input = prompt().build("에이회사 공고 알려줘");

		assertThat(input.sources().get("COUNT-COMPANY").text())
				.isEqualTo("2026년 12월 21일 기준 지원할 수 있는 공개 공고 중 에이회사의 공고는 2건이다.");
		assertThat(input.sources().get("POST-" + p1).text())
				.isEqualTo("백엔드 Kafka 플랫폼. 직무: 백엔드. 마감: 2026년 12월 31일. 요구 기술: Kafka, Redis.");
		assertThat(input.sources().get("POST-" + p3).text()).startsWith("프론트 개발자. 직무: 프론트엔드. 마감: 2026년 12월 21일.");
		assertThat(input.sources().get("POST-" + p1).to()).isEqualTo("/postings/" + p1);
		assertThat(input.sources()).doesNotContainKey("POST-" + p2);
		assertThat(input.sources().keySet()).noneMatch(id -> id.startsWith("ROLE-"));
	}

	@Test
	void 상시_채용은_마감_대신_상시로_적는다() {
		var input = prompt().build("비회사 공고 알려줘");

		assertThat(input.sources().get("COUNT-COMPANY").text()).contains("비회사의 공고는 1건이다");
		assertThat(input.sources().get("POST-" + p2).text()).contains("마감: 상시 채용.");
	}

	@Test
	void 공고가_없는_기술은_0건_근거를_넣어_사실대로_답하게_한다() {
		var input = prompt().build("Haskell 쓰는 공고 있어?");

		assertThat(input.sources().get("COUNT-SKILL-" + haskell).text())
				.isEqualTo("2026년 12월 21일 기준 지원할 수 있는 공개 공고 중 요구 기술이 Haskell인 공고는 0건이다.");
		assertThat(input.sources().keySet()).noneMatch(id -> id.startsWith("REQ-"));
	}

	@Test
	void 마감된_회사는_0건이고_공고_근거를_만들지_않는다() {
		var input = prompt().build("마감회사 공고 알려줘");

		assertThat(input.sources().get("COUNT-COMPANY").text()).contains("공고는 0건이다");
		assertThat(input.sources().keySet()).noneMatch(id -> id.startsWith("POST-"));
	}

	@Test
	void 평가용_공고만_있는_회사는_이름을_알아보지_않는다() {
		var input = prompt().build("평가회사 공고 알려줘");

		assertThat(input.sources().keySet()).noneMatch(id -> id.startsWith("COUNT-") || id.startsWith("POST-"));
	}

	@Test
	void 직무와_공고_말만_있으면_직무_공고_수를_넣는다() {
		var input = prompt().build("백엔드 공고가 몇 개야?");

		assertThat(input.sources().get("COUNT-ROLE-1").text()).isEqualTo("2026년 12월 21일 기준 지원할 수 있는 공개 공고 중 백엔드 직무 공고는 5건이다.");
		assertThat(input.sources()).containsKey("ROLE-1");
	}

	@Test
	void 공고_질문이_아니면_기존_입력과_같다() {
		var input = prompt().build("경험 기록 방법 알려줘");

		assertThat(input.sources().keySet()).noneMatch(id -> id.startsWith("COUNT-") || id.startsWith("POST-"));
		assertThat(input.sources().keySet()).contains("ROLE-1", "ROLE-2", "ROLE-3", "ROLE-4");
	}

	@Test
	void 인용_문장은_300자로_자른다() {
		long px = posting("긴회사", "긴 공고", 1, null, "NONE");
		long longKafka = requirement(px, kafka, "REQUIRED", "AI", "APPROVED", "가".repeat(400));

		var input = prompt().build("Kafka 공고");

		assertThat(input.sources().get("REQ-" + longKafka).text()).hasSize(300);
	}

	// ------------------------------------------------------------ 검증기와의 맞물림

	private static String answer(String text, String... ids) {
		return "{\"status\":\"ANSWERED\",\"claims\":[{\"text\":\"" + text + "\",\"evidenceIds\":[\""
				+ String.join("\",\"", ids) + "\"]}]}";
	}

	@Test
	void 개수_근거를_인용한_숫자는_통과하고_다른_숫자는_거절한다() {
		var input = prompt().build("Kafka 공고가 몇 개야?");
		String id = "COUNT-SKILL-" + kafka;

		for (String ok : List.of("2026-12-21 기준 Kafka를 요구하는 공고는 4건이고 필수는 2건이에요.",
				"2026년 12월 21일 기준 Kafka 공고는 4건이에요.", "12월 21일 기준 Kafka 공고는 필수 2건, 우대 1건, 기타 1건이에요.")) {
			assertThat(AssistantValidator.validate(json, answer(ok, id), input).error()).as(ok).isNull();
		}
		var wrong = AssistantValidator.validate(json, answer("Kafka를 요구하는 공고는 5건이에요.", id), input);
		assertThat(wrong.error()).isEqualTo("NUMBER_NOT_IN_INPUT");
	}

	// ------------------------------------------------------------ 보조

	private long skill(String name, String alias) {
		jdbc.update("INSERT INTO skill (competency_id, name) VALUES ((SELECT MIN(id) FROM competency), ?)", name);
		long id = jdbc.queryForObject("SELECT id FROM skill WHERE name = ?", Long.class, name);
		if (alias != null) {
			jdbc.update("INSERT INTO skill_alias (skill_id, alias) VALUES (?, ?)", id, alias);
		}
		return id;
	}

	private long posting(String company, String title, long roleId, String expiresAt, String evalSplit) {
		jdbc.update("INSERT INTO job_posting (provider, title, company, job_role_id, career_condition, body, expires_at, eval_split)"
				+ " VALUES ('MANUAL', ?, ?, ?, 'ANY', '본문', ?, ?)", title, company, roleId, expiresAt, evalSplit);
		return jdbc.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
	}

	private long requirement(long postingId, long skillId, String type, String extractedBy, String reviewStatus, String quote) {
		jdbc.update("INSERT INTO posting_requirement (posting_id, competency_id, skill_id, requirement_type, quote, extracted_by,"
				+ " review_status) VALUES (?, (SELECT MIN(id) FROM competency), ?, ?, ?, ?, ?)", postingId, skillId, type, quote,
				extractedBy, reviewStatus);
		return jdbc.queryForObject("SELECT MAX(id) FROM posting_requirement", Long.class);
	}
}
