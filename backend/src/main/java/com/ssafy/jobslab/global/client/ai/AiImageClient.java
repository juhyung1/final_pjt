package com.ssafy.jobslab.global.client.ai;

/** 이미지 생성 호출. 실패는 {@link AiClientException} (AI_NOT_CONFIGURED·AI_UNAVAILABLE). 테스트는 가짜를 넣는다. */
public interface AiImageClient {

	/** 프롬프트로 가로형 이미지 한 장을 만든다. 자동 재시도는 없다(크레딧 보호). */
	AiImage generate(String prompt);

	/** 호출에 쓰는 모델 이름 (ai_job.model 기록용). */
	String model();

	/** bytes 는 받은 그대로다. 이미지 형식·크기는 쓰는 쪽에서 확인한다. totalTokens 는 응답에 없으면 null. */
	record AiImage(byte[] bytes, Integer totalTokens) {
	}

}
