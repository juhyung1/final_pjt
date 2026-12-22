package com.ssafy.jobslab.domain.analysis.service;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

import com.ssafy.jobslab.domain.analysis.dto.AnalysisRows.ExperienceTagRow;
import com.ssafy.jobslab.domain.analysis.dto.AnalysisRows.PreferenceCheckinRow;

/**
 * 공식 f1 (통합명세서 v1.2 10절). DB 를 모르는 순수 계산이라 단위 테스트로 공식을 확인한다.
 * <ul>
 * <li>경험 점수 = 100 × Σ(핵심 역량별 기간 내 최고 level) ÷ (2 × 핵심 역량 수). 태그 없으면 0.</li>
 * <li>선호 점수 = (날짜별 retry_intent 평균들의 평균 − 1) ÷ 4 × 100.</li>
 * <li>경험 축은 이 직무 역량 태그가 달린 경험 2건 이상, 선호 축은 답한 날짜 2일 이상일 때만 숫자를 준다.</li>
 * <li>4분면은 두 축이 모두 있을 때만. 50 은 탐색용 구분선이다 (17.1).</li>
 * </ul>
 */
public final class AnalysisCalculator {

	public static final String FORMULA_VERSION = "f1";
	public static final int MIN_EXPERIENCES = 2;
	public static final int MIN_PREFERENCE_DAYS = 2;
	private static final BigDecimal HIGH = BigDecimal.valueOf(50);
	private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);
	private static final MathContext MC = MathContext.DECIMAL64;

	private AnalysisCalculator() {
	}

	public record RoleScore(long jobRoleId, BigDecimal experienceScore, BigDecimal preferenceScore,
			int evidenceCount, int preferenceDays, String quadrant, String holdReason,
			Set<Long> experienceIds, Set<Long> checkinIds) {
	}

	/**
	 * @param coreCompetencyIds 직무의 핵심 역량 id (역량 사전)
	 * @param tags 사용자의 기간 내 경험 역량 태그 전체
	 * @param checkins 사용자의 기간 내 선호 응답 체크아웃 전체 (직무 선택·retry_intent 있는 것만)
	 */
	public static RoleScore score(long jobRoleId, Collection<Long> coreCompetencyIds, List<ExperienceTagRow> tags,
			List<PreferenceCheckinRow> checkins) {
		Set<Long> core = new HashSet<>(coreCompetencyIds);

		// 경험 축: 이 직무 핵심 역량 태그가 달린 경험만 근거로 센다
		Map<Long, Integer> maxLevel = new HashMap<>();
		Set<Long> experienceIds = new HashSet<>();
		for (ExperienceTagRow tag : tags) {
			if (core.contains(tag.competencyId())) {
				experienceIds.add(tag.experienceId());
				maxLevel.merge(tag.competencyId(), tag.level(), Math::max);
			}
		}
		int evidenceCount = experienceIds.size();
		BigDecimal experienceScore = null;
		if (!core.isEmpty() && evidenceCount >= MIN_EXPERIENCES) {
			int sum = maxLevel.values().stream().mapToInt(Integer::intValue).sum();
			experienceScore = HUNDRED.multiply(BigDecimal.valueOf(sum))
					.divide(BigDecimal.valueOf(2L * core.size()), MC);
		}

		// 선호 축: 날짜별 평균 → 날짜 평균들의 동일 가중 평균
		Map<LocalDate, List<Integer>> byDate = new TreeMap<>();
		Set<Long> checkinIds = new HashSet<>();
		for (PreferenceCheckinRow c : checkins) {
			if (c.jobRoleId() == jobRoleId) {
				byDate.computeIfAbsent(c.doneDate(), d -> new ArrayList<>()).add(c.retryIntent());
				checkinIds.add(c.id());
			}
		}
		int preferenceDays = byDate.size();
		BigDecimal preferenceScore = null;
		if (preferenceDays >= MIN_PREFERENCE_DAYS) {
			BigDecimal sumOfDayAverages = BigDecimal.ZERO;
			for (List<Integer> answers : byDate.values()) {
				int daySum = answers.stream().mapToInt(Integer::intValue).sum();
				sumOfDayAverages = sumOfDayAverages
						.add(BigDecimal.valueOf(daySum).divide(BigDecimal.valueOf(answers.size()), MC));
			}
			BigDecimal average = sumOfDayAverages.divide(BigDecimal.valueOf(preferenceDays), MC);
			preferenceScore = average.subtract(BigDecimal.ONE).divide(BigDecimal.valueOf(4), MC).multiply(HUNDRED);
		}

		String quadrant = null;
		String holdReason = null;
		if (experienceScore != null && preferenceScore != null) {
			quadrant = quadrant(experienceScore, preferenceScore);
		} else {
			holdReason = holdReason(core.isEmpty(), evidenceCount, preferenceDays, experienceScore == null);
		}
		return new RoleScore(jobRoleId, experienceScore, preferenceScore, evidenceCount, preferenceDays, quadrant,
				holdReason, experienceIds, checkinIds);
	}

	static String quadrant(BigDecimal experience, BigDecimal preference) {
		boolean expHigh = experience.compareTo(HIGH) >= 0;
		boolean prefHigh = preference.compareTo(HIGH) >= 0;
		if (expHigh && prefHigh) {
			return "NEXT_CANDIDATE";
		}
		if (expHigh) {
			return "CHECK_PREFERENCE";
		}
		if (prefHigh) {
			return "EXPAND_EXPERIENCE";
		}
		return "LOW_PRIORITY";
	}

	/** 보류 이유는 하나만 준다. 근거가 전혀 없음 → 사전 비어 있음 → 경험 부족 → 선호 부족 순. */
	static String holdReason(boolean dictionaryEmpty, int evidenceCount, int preferenceDays,
			boolean experienceMissing) {
		if (evidenceCount == 0 && preferenceDays == 0) {
			return "NO_EVIDENCE";
		}
		if (dictionaryEmpty) {
			return "DICTIONARY_EMPTY";
		}
		if (experienceMissing) {
			return "EXPERIENCE_COUNT_LT_2";
		}
		return "PREFERENCE_DAYS_LT_2";
	}

}
