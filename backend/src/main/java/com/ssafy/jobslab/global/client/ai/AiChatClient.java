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

	/**
	 * 답이 긴 기능(자소서 초안)이 출력 상한(max_tokens)을 직접 정할 때 쓴다. 기본 구현은 상한을 무시하고 위 메서드를 부른다.
	 */
	default AiCompletion complete(String systemPrompt, String userPrompt, int maxTokens) {
		return complete(systemPrompt, userPrompt);
	}

	/**
	 * 모델과 temperature 를 이 호출에만 정할 때 쓴다 (공고 추출, 공고 도우미). 기본 구현은 둘을 무시하고 첫 메서드를 부른다.
	 */
	default AiCompletion complete(String systemPrompt, String userPrompt, String model, double temperature) {
		return complete(systemPrompt, userPrompt);
	}

	/** 모델·temperature 와 출력 상한을 함께 정할 때 쓴다 (자소서 첨삭·다시 쓰기). 기본 구현은 상한을 무시한다. */
	default AiCompletion complete(String systemPrompt, String userPrompt, String model, double temperature, int maxTokens) {
		return complete(systemPrompt, userPrompt, model, temperature);
	}

	/** 모델 응답 본문과 사용 토큰 수(모르면 null). */
	record AiCompletion(String content, Integer totalTokens) {
	}

}
