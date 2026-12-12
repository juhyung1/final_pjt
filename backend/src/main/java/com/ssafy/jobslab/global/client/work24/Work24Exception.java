package com.ssafy.jobslab.global.client.work24;

/** 고용24 호출 실패. 메시지에 주소(키가 들어 있다)를 넣지 않는다. */
public class Work24Exception extends RuntimeException {

	public Work24Exception(String message) {
		super(message);
	}

}
