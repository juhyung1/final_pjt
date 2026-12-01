package com.ssafy.jobslab.global.client.careernet;

/** 커리어넷 호출 실패. 메시지에 인증키나 요청 주소를 넣지 않는다. */
public class CareerNetException extends RuntimeException {

	public CareerNetException(String message) {
		super(message);
	}

}
