package com.ssafy.jobslab.global.client.ai;

/**
 * 채팅 모델 호출 한 번. 도구(function calling)는 주지 않고 JSON 한 덩어리만 받는다.
 * 테스트는 이 인터페이스를 가짜로 바꿔 실제 호출을 하지 않는다.
 */
public interface AiChatClient {

	/**
	 * @throws AiClientException 키가 없거나, 호출·응답 읽기에 실패했을 때
	 */
	AiCompletion complete(String systemPrompt, String userPrompt);

	/** 모델 응답 본문과 사용 토큰 수(모르면 null). */
	record AiCompletion(String content, Integer totalTokens) {
	}

}
