package com.ssafy.jobslab.global.client.publicdata;

/**
 * 공공데이터포털 호출 실패. 키가 주소(query)에 들어가므로 원래 예외 메시지와 cause 는 넣지 않는다.
 */
public class PublicDataException extends RuntimeException {

	public PublicDataException(String message) {
		super(message);
	}

}
