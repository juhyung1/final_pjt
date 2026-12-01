package com.ssafy.jobslab.global.client.careernet;

/**
 * 커리어넷 직업백과 상세에서 우리가 쓰는 값만 담는다.
 *
 * @param jobCode 커리어넷 직업 코드(job_cd). 상세 조회 주소의 seq 값과 같다.
 * @param jobName 직업 이름
 * @param summary 하는 일 문장들을 줄바꿈으로 이은 것. 없으면 null
 */
public record CareerNetJob(int jobCode, String jobName, String summary) {
}
