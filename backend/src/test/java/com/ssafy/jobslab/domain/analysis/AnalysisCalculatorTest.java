package com.ssafy.jobslab.domain.analysis;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.ssafy.jobslab.domain.analysis.dto.AnalysisRows.ExperienceTagRow;
import com.ssafy.jobslab.domain.analysis.dto.AnalysisRows.PreferenceCheckinRow;
import com.ssafy.jobslab.domain.analysis.service.AnalysisCalculator;
import com.ssafy.jobslab.domain.analysis.service.AnalysisCalculator.RoleScore;

/** 공식 f1 (통합명세서 v1.2 10절)의 예시값과 경계. */
class AnalysisCalculatorTest {

	static final List<Long> CORE = List.of(1L, 2L, 3L, 4L);
	static final LocalDate D1 = LocalDate.of(2026, 11, 2);
	static final LocalDate D2 = LocalDate.of(2026, 11, 3);

	static ExperienceTagRow tag(long experienceId, long competencyId, int level) {
		return new ExperienceTagRow(experienceId, 1, competencyId, level);
	}

	static PreferenceCheckinRow pref(long id, long jobRoleId, int retryIntent, LocalDate date) {
		return new PreferenceCheckinRow(id, jobRoleId, retryIntent, date);
	}

	@Test
	void 명세_예시_역량4개_중_단독1_도움1이면_경험_37_5() {
		RoleScore s = AnalysisCalculator.score(1, CORE, List.of(tag(10, 1, 2), tag(11, 2, 1)), List.of());
		assertThat(s.experienceScore()).isEqualByComparingTo("37.5");
		assertThat(s.evidenceCount()).isEqualTo(2);
	}

	@Test
	void 같은_역량을_여러_번_기록하면_최고_level만_쓴다() {
		RoleScore s = AnalysisCalculator.score(1, CORE, List.of(tag(10, 1, 1), tag(11, 1, 2), tag(12, 1, 1)),
				List.of());
		assertThat(s.experienceScore()).isEqualByComparingTo("25");
		assertThat(s.evidenceCount()).isEqualTo(3);
	}

	@Test
	void 다른_직무_역량_태그는_근거로_세지_않는다() {
		RoleScore s = AnalysisCalculator.score(1, CORE, List.of(tag(10, 1, 2), tag(11, 99, 2)), List.of());
		assertThat(s.evidenceCount()).isEqualTo(1);
		assertThat(s.experienceScore()).isNull();
	}

	@Test
	void 명세_예시_선호_4와_5면_87_5() {
		RoleScore s = AnalysisCalculator.score(1, CORE, List.of(),
				List.of(pref(1, 1, 4, D1), pref(2, 1, 5, D2)));
		assertThat(s.preferenceScore()).isEqualByComparingTo("87.5");
		assertThat(s.preferenceDays()).isEqualTo(2);
	}

	@Test
	void 선호는_날짜별_평균을_먼저_내고_날짜끼리_같은_가중치() {
		// D1: 1,1,1 → 1 / D2: 5 → 5 → 평균 3 → 50. 응답 단순 평균(2)이면 25 가 된다.
		RoleScore s = AnalysisCalculator.score(1, CORE, List.of(),
				List.of(pref(1, 1, 1, D1), pref(2, 1, 1, D1), pref(3, 1, 1, D1), pref(4, 1, 5, D2)));
		assertThat(s.preferenceScore()).isEqualByComparingTo("50");
	}

	@Test
	void 선호_응답이_하루뿐이면_선호_축은_null과_PREFERENCE_DAYS_LT_2() {
		RoleScore s = AnalysisCalculator.score(1, CORE, List.of(tag(10, 1, 2), tag(11, 2, 2)),
				List.of(pref(1, 1, 5, D1), pref(2, 1, 5, D1)));
		assertThat(s.preferenceScore()).isNull();
		assertThat(s.quadrant()).isNull();
		assertThat(s.holdReason()).isEqualTo("PREFERENCE_DAYS_LT_2");
	}

	@Test
	void 근거가_전혀_없으면_NO_EVIDENCE() {
		RoleScore s = AnalysisCalculator.score(1, CORE, List.of(), List.of(pref(1, 2, 5, D1)));
		assertThat(s.experienceScore()).isNull();
		assertThat(s.preferenceScore()).isNull();
		assertThat(s.holdReason()).isEqualTo("NO_EVIDENCE");
	}

	@Test
	void 경험_1건이면_EXPERIENCE_COUNT_LT_2() {
		RoleScore s = AnalysisCalculator.score(1, CORE, List.of(tag(10, 1, 2)),
				List.of(pref(1, 1, 5, D1), pref(2, 1, 5, D2)));
		assertThat(s.preferenceScore()).isEqualByComparingTo("100");
		assertThat(s.holdReason()).isEqualTo("EXPERIENCE_COUNT_LT_2");
	}

	@Test
	void 역량_사전이_비면_DICTIONARY_EMPTY() {
		RoleScore s = AnalysisCalculator.score(1, List.of(), List.of(),
				List.of(pref(1, 1, 5, D1), pref(2, 1, 5, D2)));
		assertThat(s.experienceScore()).isNull();
		assertThat(s.holdReason()).isEqualTo("DICTIONARY_EMPTY");
	}

	@Test
	void 사분면은_50_이상을_높음으로_본다() {
		// 경험 50 = 4개 중 단독 2개, 선호 50 = 평균 3
		List<ExperienceTagRow> exp50 = List.of(tag(10, 1, 2), tag(11, 2, 2));
		List<ExperienceTagRow> exp25 = List.of(tag(10, 1, 1), tag(11, 2, 1));
		List<PreferenceCheckinRow> pref50 = List.of(pref(1, 1, 3, D1), pref(2, 1, 3, D2));
		List<PreferenceCheckinRow> pref25 = List.of(pref(1, 1, 2, D1), pref(2, 1, 2, D2));
		assertThat(AnalysisCalculator.score(1, CORE, exp50, pref50).quadrant()).isEqualTo("NEXT_CANDIDATE");
		assertThat(AnalysisCalculator.score(1, CORE, exp50, pref25).quadrant()).isEqualTo("CHECK_PREFERENCE");
		assertThat(AnalysisCalculator.score(1, CORE, exp25, pref50).quadrant()).isEqualTo("EXPAND_EXPERIENCE");
		RoleScore low = AnalysisCalculator.score(1, CORE, exp25, pref25);
		assertThat(low.quadrant()).isEqualTo("LOW_PRIORITY");
		assertThat(low.holdReason()).isNull();
		assertThat(low.experienceScore()).isEqualByComparingTo(BigDecimal.valueOf(25));
	}

}
