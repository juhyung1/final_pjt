package com.ssafy.jobslab.domain.notification;

/**
 * 알림이 가리키는 대상 종류 (WD-01). notification.target_type 에 들어간다.
 * 대상 id 와 함께 화면이 어디로 이동할지 정하는 데 쓴다.
 */
public enum TargetType {
	EXPERIENCE,
	POST,
	AI_JOB,
	POSTING,
	USER,
	TEAM,
	SCHEDULE
}
