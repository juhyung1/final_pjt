package com.ssafy.jobslab.domain.analysis.dto;

import java.time.LocalDate;

/** 스냅샷 저장용. MyBatis 가 생성된 id 를 넣어야 해서 record 가 아닌 클래스로 둔다. */
public class SnapshotInsert {

	private Long id;
	private final long userId;
	private final LocalDate periodStart;
	private final LocalDate periodEnd;
	private final String exploreGoal;
	private final int inputRevision;
	private final String formulaVersion;
	private final String dictionaryVersion;

	public SnapshotInsert(long userId, LocalDate periodStart, LocalDate periodEnd, String exploreGoal,
			int inputRevision, String formulaVersion, String dictionaryVersion) {
		this.userId = userId;
		this.periodStart = periodStart;
		this.periodEnd = periodEnd;
		this.exploreGoal = exploreGoal;
		this.inputRevision = inputRevision;
		this.formulaVersion = formulaVersion;
		this.dictionaryVersion = dictionaryVersion;
	}

	public Long getId() {
		return id;
	}

	public void setId(Long id) {
		this.id = id;
	}

	public long getUserId() {
		return userId;
	}

	public LocalDate getPeriodStart() {
		return periodStart;
	}

	public LocalDate getPeriodEnd() {
		return periodEnd;
	}

	public String getExploreGoal() {
		return exploreGoal;
	}

	public int getInputRevision() {
		return inputRevision;
	}

	public String getFormulaVersion() {
		return formulaVersion;
	}

	public String getDictionaryVersion() {
		return dictionaryVersion;
	}

}
