package com.ssafy.jobslab.global.client.ai;

/**
 * AI 호출 실패. 메시지에는 원인 종류만 넣는다 (프롬프트·응답 원문, 키를 남기지 않는다).
 *
 * @param code {@code AI_NOT_CONFIGURED}(키 없음) 또는 {@code AI_UNAVAILABLE}(호출·응답 실패)
 */
public class AiClientException extends RuntimeException {

	private final String code;

	public AiClientException(String code, String message) {
		super(message);
		this.code = code;
	}

	public String getCode() {
		return code;
	}

}
